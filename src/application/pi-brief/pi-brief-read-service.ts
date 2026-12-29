import { and, eq, inArray } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { calculateTeamPiCapacity } from '@/domain/capacity/engine';
import {
  computePiBriefLoad,
  computePiBriefRawCapacity,
} from '@/domain/capacity/raw';
import { velocityLabel } from '@/domain/capacity/velocity';
import {
  PiBriefQuerySchema,
  summarizeObjectiveBv,
  type PiBriefCapacityView,
  type PiBriefView,
} from '@/domain/pi-brief';
import {
  computeFeatureProgress,
  deriveFeatureSprintSpan,
  deriveFeatureStatus,
} from '@/domain/registry/feature-rollup';
import {
  features,
  piObjectives,
  workflowStates,
  workItems,
} from '@/persistence/schema';
import { resolveOperatorToday } from '../backlog/sprint-change';
import { readTeamPiCapacityInput } from '../capacity/capacity-service';
import { readTeamPiBriefDependenciesInTx } from '../dependencies/dependency-read-service';
import {
  validate,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import type { WorkItemOptions } from '../work-items/work-item-store';
import { readBriefContextInTx } from './brief-guards';
import { readConfidenceVoteInTx } from './confidence-vote-service';
import { readPiObjectivesInTx } from './objective-service';
import { readBriefMembersInTx, readTeamRisksInTx } from './risk-service';

type Capacity = ReturnType<typeof calculateTeamPiCapacity>;
const naturalOrder = new Intl.Collator('en', { numeric: true });

function capacityView(
  view: Capacity,
  {
    archivedPlannedCategories,
    breakdownByIteration,
  }: Awaited<ReturnType<typeof readTeamPiCapacityInput>>,
): PiBriefCapacityView {
  const plannedSp = view.kpi.plannedSp ?? 0;
  const forecastSp = view.kpi.piForecastSpDisplay;
  const load = computePiBriefLoad(plannedSp, forecastSp);
  return {
    development: {
      plannedSp,
      forecastSp,
      utilizationPct: load.loadPct,
      band: load.band,
      categories: [
        ...view.allocation.rows.map((row) => {
          const planned = row.piPlannedSp ?? 0;
          const budgetSp = row.piBudgetSpDisplay;
          return {
            categoryId: row.categoryId,
            name: row.name,
            color: row.color,
            plannedSp: planned,
            budgetSp,
            overBudget: budgetSp !== null && planned > budgetSp,
            isArchived: false,
          };
        }),
        ...archivedPlannedCategories.map((row) => ({
          categoryId: row.categoryId,
          name: row.categoryName,
          color: row.color,
          plannedSp: row.piPlannedSp,
          budgetSp: null,
          overBudget: false,
          isArchived: true,
        })),
      ],
    },
    raw: computePiBriefRawCapacity(view),
    sprints: {
      velocitySummary: {
        value: view.velocity.value,
        source: view.velocity.source,
        label: velocityLabel(view.velocity),
      },
      rows: view.iterations.map((sprint) => {
        const breakdown = breakdownByIteration.get(sprint.iterationId)!;
        return {
          iterationId: sprint.iterationId,
          name: sprint.name,
          kind: sprint.kind,
          devDaysDisplay: sprint.teamDevDaysDisplay,
          forecastSpDisplay: sprint.forecastSpDisplay,
          committedSp: breakdown.committedBaseSp - breakdown.bufferSp,
          bufferSp: breakdown.bufferSp,
          // The base already includes Buffers.
          nonStretchSp: breakdown.committedBaseSp,
          stretchSp: breakdown.stretchSp,
          plannedSp: breakdown.plannedSp,
          ...computePiBriefLoad(breakdown.plannedSp, sprint.forecastSpDisplay),
        };
      }),
    },
  };
}

async function readFeatureItems(
  tx: Tx,
  { teamId, piId }: { teamId: string; piId: string },
  sprints: Capacity['iterations'],
) {
  const rows = await tx
    .select({
      id: features.id,
      featureKey: features.featureKey,
      name: features.name,
      colorToken: features.colorToken,
    })
    .from(features)
    .where(and(eq(features.owningTeamId, teamId), eq(features.piId, piId)));
  const children = await tx
    .select({
      featureId: workItems.featureId,
      sprintId: workItems.sprintId,
      sizeSp: workItems.sizeSp,
      isRemoved: workItems.isRemoved,
      stateType: workflowStates.stateType,
    })
    .from(workItems)
    .innerJoin(workflowStates, eq(workflowStates.id, workItems.stateId))
    .where(
      and(
        inArray(
          workItems.featureId,
          rows.map(({ id }) => id),
        ),
        eq(workItems.isRemoved, false),
      ),
    );
  return rows
    .sort((a, b) => naturalOrder.compare(a.featureKey, b.featureKey))
    .map((feature) => {
      const items = children.filter((c) => c.featureId === feature.id);
      const span = deriveFeatureSprintSpan(items, sprints);
      return {
        ...feature,
        rollupStatus: deriveFeatureStatus(items),
        totalSp: computeFeatureProgress(items, sprints).totalSp,
        spanStartIndex: span?.startSprintIndex ?? null,
        spanEndIndex: span?.endSprintIndex ?? null,
      };
    });
}

export async function getTeamPiBrief(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
): Promise<PiBriefView> {
  const { tz, ...scope } = validate(PiBriefQuerySchema, input);
  return db.transaction(
    async (tx) => {
      const { teamId, piId } = scope;
      const { train, team, pi } = await readBriefContextInTx(tx, scope);
      const { today } = await resolveOperatorToday(
        tx,
        tz ?? options.tz,
        options,
      );
      const capacityInput = await readTeamPiCapacityInput(tx, scope, today);
      const capacity = calculateTeamPiCapacity(capacityInput);
      const objectives = await readPiObjectivesInTx(
        tx,
        and(eq(piObjectives.teamId, teamId), eq(piObjectives.piId, piId)),
      );
      return {
        context: {
          train: {
            id: train.id,
            name: train.name,
            recordStatus: train.recordStatus,
          },
          team: {
            id: team.id,
            name: team.name,
            recordStatus: team.recordStatus,
          },
          pi: {
            id: pi.id,
            name: pi.name,
            startDate: pi.startDate,
            endDate: pi.endDate,
            recordStatus: pi.recordStatus,
          },
          readOnly: capacity.readOnly,
          sprints: capacity.iterations.map((sprint) => ({
            id: sprint.iterationId,
            name: sprint.name,
            kind: sprint.kind,
            scheduledStartDate: sprint.scheduledStartDate,
            scheduledEndDate: sprint.scheduledEndDate,
          })),
          teamMembers: await readBriefMembersInTx(tx, teamId, pi, today),
        },
        objectives: { ...summarizeObjectiveBv(objectives), items: objectives },
        confidenceVote: await readConfidenceVoteInTx(tx, scope),
        features: {
          sprints: capacity.iterations.map(({ iterationId, name, kind }) => ({
            id: iterationId,
            name,
            kind,
          })),
          items: await readFeatureItems(tx, scope, capacity.iterations),
        },
        capacity: capacityView(capacity, capacityInput),
        dependencies: {
          items: await readTeamPiBriefDependenciesInTx(tx, teamId, piId, today),
        },
        risks: { items: await readTeamRisksInTx(tx, scope) },
      };
    },
    { accessMode: 'read only' },
  );
}
