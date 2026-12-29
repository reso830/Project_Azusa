import { createHash } from 'node:crypto';
import { readFeatureDependenciesInTx } from '../dependencies/dependency-read-service';
import {
  computeFeatureProgress,
  deriveFeatureStatus,
} from '@/domain/registry/feature-rollup';
import {
  affectedWorkItemRisksInTx,
  listRisksLinkedToTargetInTx,
  reconcileIrrelevantDependencyRiskLinksInTx,
  reconcileObjectiveFeaturesForFeatureInTx,
  reconcileRiskLinksForTargetsInTx,
} from '../pi-brief/brief-guards';
import { linkedExternalIdsInTx } from '../dependencies/external-placement-reconcile';
import type { FeatureLinkedRiskSummary } from '@/domain/pi-brief';
import { computeTeamIterationSchedule } from '@/domain/organization/cadence';
import { resolveOperatorToday } from '../backlog/sprint-change';
import {
  cleanupProjectBoardLayoutsInTx,
  invalidateFeatureBoardPlacementsInTx,
  invalidateWorkItemBoardPlacementsInTx,
} from '../pi-board/placement-store';
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  max,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '@/domain/audit/actor';
import { IdPathSchema } from '@/domain/organization/schemas';
import {
  deriveCurrentHighLevelEstimate,
  deriveParticipatingTeams,
  type EstimateRevisionView,
  type FeatureDetail,
  type FeatureSummary,
  type ProjectSummary,
  type RegistryView,
} from '@/domain/registry/read-models';
import {
  CreateFeatureCommentSchema,
  FeatureImpactQuerySchema,
  CreateEstimateRevisionSchema,
  CreateFeatureSchema,
  CreateProjectSchema,
  DeleteFeatureSchema,
  formatAutoFeatureKey,
  MoveProjectFeaturesSchema,
  normalizeKeyForCompare,
  RegistryQuerySchema,
  UpdateEstimateRevisionSchema,
  UpdateFeatureSchema,
  UpdateProjectSchema,
  type HighLevelEstimateUnit,
} from '@/domain/registry/schemas';
import {
  featureComments,
  featureHistoryEvents,
  boardPlacements,
  piObjectiveFeatures,
  piObjectives,
  members,
  iterations,
  workflowStates,
  workItemStateChanges,
  featureEstimateRevisions,
  featureKeySequences,
  features,
  pis,
  projects,
  teams,
  trains,
  workItems,
  workItemTeamChanges,
} from '@/persistence/schema';
import {
  type OrganizationTransaction as Tx,
  ConflictError,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  writeOrganization,
} from '../organization/errors';
import {
  formatActorDisplay,
  resolveWorkItemActor,
} from '../work-items/actor-resolver';
import {
  guardWorkItemReferences,
  linkedInternalIdsInTx,
  reconcileFeatureWorkItems,
} from '../work-items/work-item-store';

type Project = typeof projects.$inferSelect;
type Feature = typeof features.$inferSelect;
type Estimate = typeof featureEstimateRevisions.$inferSelect;
type ActorOptions = { actor?: string };

const duplicateProject = 'A Project with this name already exists in this ART.';
const duplicateFeature = 'A Feature with this key already exists in this ART.';
const featureKeyOrder = new Intl.Collator('en', { numeric: true });

async function requireActiveArt(db: PgliteDatabase, id: string) {
  const art = requireRecord(
    await db.select().from(trains).where(eq(trains.id, id)),
    'ART',
  );
  requireActive(art, 'ART');
}

async function findProject(db: PgliteDatabase, id: string) {
  return requireRecord(
    await db.select().from(projects).where(eq(projects.id, id)),
    'Project',
  );
}

async function checkOwnership(
  db: PgliteDatabase,
  trainId: string,
  project: Project,
  owningTeamId: string,
  piId: string,
  previous?: Feature,
) {
  const team = requireRecord(
    await db.select().from(teams).where(eq(teams.id, owningTeamId)),
    'Team',
  );
  const pi = requireRecord(
    await db.select().from(pis).where(eq(pis.id, piId)),
    'PI',
  );
  if (
    project.trainId !== trainId ||
    team.trainId !== trainId ||
    pi.trainId !== trainId
  ) {
    throw new ValidationError(
      'The Project, owning Team, and PI must belong to the Feature’s ART.',
    );
  }
  if (owningTeamId !== previous?.owningTeamId) requireActive(team, 'Team');
  if (piId !== previous?.piId) requireActive(pi, 'PI');
}

function mapAudit({
  createdAt,
  updatedAt,
  createdBy,
  updatedBy,
}: Pick<Project, 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) {
  return {
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    createdBy,
    updatedBy,
  };
}

function mapEstimate(row: Estimate): EstimateRevisionView {
  const edited = row.updatedAt.getTime() !== row.createdAt.getTime();
  return {
    id: row.id,
    revisionNumber: row.revisionNumber,
    estimateValue: Number(row.estimateValue),
    estimateUnit: row.estimateUnit,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    editedAt: edited ? row.updatedAt.toISOString() : null,
    editedBy: edited ? row.updatedBy : null,
  };
}

function readFeatureRows(db: PgliteDatabase, filter: SQL) {
  return db
    .select({
      ...getTableColumns(features),
      projectName: projects.name,
      projectColor: projects.color,
      owningTeamName: teams.name,
      owningTeamStatus: teams.recordStatus,
      piName: pis.name,
      piStatus: pis.recordStatus,
    })
    .from(features)
    .innerJoin(projects, eq(features.projectId, projects.id))
    .innerJoin(teams, eq(features.owningTeamId, teams.id))
    .innerJoin(pis, eq(features.piId, pis.id))
    .where(filter);
}

async function readFeatureSummaries(
  db: PgliteDatabase,
  filter: SQL,
): Promise<FeatureSummary[]> {
  const rows = await readFeatureRows(db, filter);
  if (!rows.length) return [];
  const revisions = await db
    .selectDistinctOn([featureEstimateRevisions.featureId], {
      estimate: featureEstimateRevisions,
      count:
        sql<number>`count(*) over (partition by ${featureEstimateRevisions.featureId})`.mapWith(
          Number,
        ),
    })
    .from(featureEstimateRevisions)
    .innerJoin(features, eq(featureEstimateRevisions.featureId, features.id))
    .where(filter)
    .orderBy(
      asc(featureEstimateRevisions.featureId),
      desc(featureEstimateRevisions.revisionNumber),
    );
  const byFeature = new Map(
    revisions.map((row) => [row.estimate.featureId, row]),
  );
  rows.sort(
    (a, b) =>
      featureKeyOrder.compare(a.featureKey, b.featureKey) ||
      a.id.localeCompare(b.id, 'en'),
  );
  return rows.map((row) => {
    const current = byFeature.get(row.id);
    return {
      ...row,
      ...mapAudit(row),
      currentEstimate: current ? mapEstimate(current.estimate) : null,
      estimateRevisionCount: current?.count ?? 0,
    };
  });
}

function mapProject(
  project: Project,
  owned: Parameters<typeof deriveParticipatingTeams>[0],
): ProjectSummary {
  return {
    ...project,
    ...mapAudit(project),
    featureCount: owned.length,
    participatingTeams: deriveParticipatingTeams(owned),
  };
}

async function readFeatureDetail(
  db: PgliteDatabase,
  id: string,
): Promise<FeatureDetail> {
  const record = requireRecord(
    await readFeatureRows(db, eq(features.id, id)),
    'Feature',
  );
  await requireActiveArt(db, record.trainId);
  const rows = await db
    .select()
    .from(featureEstimateRevisions)
    .where(eq(featureEstimateRevisions.featureId, id))
    .orderBy(asc(featureEstimateRevisions.revisionNumber));
  const estimateHistory = rows.map(mapEstimate);
  return {
    ...record,
    ...mapAudit(record),
    currentEstimate: deriveCurrentHighLevelEstimate(estimateHistory),
    estimateRevisionCount: estimateHistory.length,
    estimateHistory,
  };
}

export function getRegistryView(
  db: PgliteDatabase,
  input: unknown = {},
): Promise<RegistryView> {
  const { trainId } = validate(RegistryQuerySchema, input);
  return db.transaction(async (tx) => {
    const active = await tx
      .select({
        id: trains.id,
        name: trains.name,
        recordStatus: trains.recordStatus,
      })
      .from(trains)
      .where(eq(trains.recordStatus, 'active'))
      .orderBy(asc(trains.name), asc(trains.id));
    if (trainId && !active.some((train) => train.id === trainId))
      await requireActiveArt(tx, trainId);
    const selected = trainId ?? active[0]?.id;
    if (!selected)
      return {
        trains: active,
        selectedTrainId: null,
        nextFeatureKey: null,
        teams: [],
        pis: [],
        projects: [],
        features: [],
      };

    const featureList = await readFeatureSummaries(
      tx,
      eq(features.trainId, selected),
    );
    const projectRows = await tx
      .select()
      .from(projects)
      .where(eq(projects.trainId, selected))
      .orderBy(asc(projects.name), asc(projects.id));
    const teamRows = await tx
      .select({
        id: teams.id,
        name: teams.name,
        recordStatus: teams.recordStatus,
      })
      .from(teams)
      .where(eq(teams.trainId, selected))
      .orderBy(asc(teams.name), asc(teams.id));
    const piRows = await tx
      .select({
        id: pis.id,
        name: pis.name,
        startDate: pis.startDate,
        endDate: pis.endDate,
        lifecycleStatus: pis.lifecycleStatus,
        recordStatus: pis.recordStatus,
      })
      .from(pis)
      .where(eq(pis.trainId, selected))
      .orderBy(asc(pis.startDate), asc(pis.id));
    const linkedTeams = new Set(
      featureList.map(({ owningTeamId }) => owningTeamId),
    );
    const linkedPis = new Set(featureList.map(({ piId }) => piId));
    const byProject = new Map<string, FeatureSummary[]>();
    for (const feature of featureList) {
      const owned = byProject.get(feature.projectId);
      if (owned) owned.push(feature);
      else byProject.set(feature.projectId, [feature]);
    }
    const [sequence] = await tx
      .select({ lastNumber: featureKeySequences.lastNumber })
      .from(featureKeySequences)
      .where(eq(featureKeySequences.trainId, selected));
    const usedKeys = new Set(
      featureList.map(({ featureKey }) => normalizeKeyForCompare(featureKey)),
    );
    let number = (sequence?.lastNumber ?? 0) + 1;
    while (usedKeys.has(normalizeKeyForCompare(formatAutoFeatureKey(number))))
      number++;
    return {
      trains: active,
      selectedTrainId: selected,
      nextFeatureKey: formatAutoFeatureKey(number),
      teams: teamRows.filter(
        ({ id, recordStatus }) =>
          recordStatus === 'active' || linkedTeams.has(id),
      ),
      pis: piRows.filter(
        ({ id, recordStatus }) =>
          recordStatus === 'active' || linkedPis.has(id),
      ),
      projects: projectRows.map((row) =>
        mapProject(row, byProject.get(row.id) ?? []),
      ),
      features: featureList,
    };
  });
}

export async function createProject(
  db: PgliteDatabase,
  input: unknown,
  options: ActorOptions = {},
) {
  const data = validate(CreateProjectSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      await requireActiveArt(tx, data.trainId);
      const row = requireRecord(
        await tx
          .insert(projects)
          .values({ ...data, createdBy: actor, updatedBy: actor })
          .returning(),
        'Project',
      );
      return mapProject(row, []);
    },
    duplicateProject,
  );
}

export async function updateProject(
  db: PgliteDatabase,
  projectId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: projectId });
  const data = validate(UpdateProjectSchema, input);
  return writeOrganization(
    db,
    async (tx) => {
      await requireActiveArt(tx, (await findProject(tx, id)).trainId);
      const row = requireRecord(
        await tx
          .update(projects)
          .set({ ...data, updatedBy: resolveActor(options.actor) })
          .where(eq(projects.id, id))
          .returning(),
        'Project',
      );
      return mapProject(
        row,
        await readFeatureRows(tx, eq(features.projectId, id)),
      );
    },
    duplicateProject,
  );
}

export async function deleteProject(db: PgliteDatabase, projectId: string) {
  const { id } = validate(IdPathSchema, { id: projectId });
  return writeOrganization(
    db,
    async (tx) => {
      await requireActiveArt(tx, (await findProject(tx, id)).trainId);
      await guardWorkItemReferences(
        tx,
        eq(workItems.projectId, id),
        'Project',
        or(
          eq(workItemTeamChanges.fromProjectId, id),
          eq(workItemTeamChanges.toProjectId, id),
        ),
      );
      const count = await tx.$count(features, eq(features.projectId, id));
      if (count > 0) {
        const label = count === 1 ? 'Feature' : 'Features';
        throw new ConflictError(
          `Remove ${count} ${label} from this Project before deleting it.`,
        );
      }
      await cleanupProjectBoardLayoutsInTx(tx, id);
      await tx.delete(projects).where(eq(projects.id, id));
      return { deletedId: id };
    },
    'This Project is referenced by other records.',
  );
}

export async function getFeatureDetail(db: PgliteDatabase, featureId: string) {
  const { id } = validate(IdPathSchema, { id: featureId });
  return db.transaction((tx) => readFeatureDetail(tx, id));
}

export async function moveProjectFeatures(
  db: PgliteDatabase,
  projectId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: projectId });
  const { targetProjectId } = validate(MoveProjectFeaturesSchema, input);
  if (id === targetProjectId)
    throw new ValidationError('Choose another Project.');
  return writeOrganization(db, async (tx) => {
    const candidates = await tx
      .select()
      .from(projects)
      .where(inArray(projects.id, [id, targetProjectId]))
      .orderBy(asc(projects.id))
      .for('update');
    const project = requireRecord(
      candidates.filter((row) => row.id === id),
      'Project',
    );
    const target = requireRecord(
      candidates.filter((row) => row.id === targetProjectId),
      'Project',
    );
    if (project.trainId !== target.trainId)
      throw new ValidationError('Both Projects must belong to the same ART.');
    await requireActiveArt(tx, project.trainId);
    const actor = options.actor
      ? resolveActor(options.actor)
      : await resolveWorkItemActor(tx);
    const rows = await tx
      .update(features)
      .set({ projectId: target.id, updatedBy: actor })
      .where(eq(features.projectId, id))
      .returning({ id: features.id });
    if (rows.length) {
      const ids = rows.map((r) => r.id);
      const children = await tx
        .select({ id: workItems.id })
        .from(workItems)
        .where(inArray(workItems.featureId, ids));
      await reconcileFeatureWorkItems(tx, ids, target.id, actor);
      await invalidateWorkItemBoardPlacementsInTx(
        tx,
        children.map((c) => c.id),
      );
      await invalidateFeatureBoardPlacementsInTx(tx, ids);
      await tx.insert(featureHistoryEvents).values(
        ids.map((featureId) => ({
          featureId,
          eventType: 'project_changed' as const,
          summary:
            'Changed Project from ' + project.name + ' to ' + target.name,
          recordedBy: actor,
          payloadJson: { fromProjectId: id, toProjectId: target.id },
        })),
      );
    }
    const owned = await readFeatureSummaries(
      tx,
      eq(features.projectId, target.id),
    );
    return {
      moved: rows.length,
      project: mapProject(project, []),
      target: mapProject(target, owned),
    };
  });
}

async function nextFeatureKey(
  db: PgliteDatabase,
  trainId: string,
  actor: string,
) {
  // The upsert locks the counter until the Feature creation transaction finishes.
  while (true) {
    const { lastNumber } = requireRecord(
      await db
        .insert(featureKeySequences)
        .values({ trainId, lastNumber: 1, createdBy: actor, updatedBy: actor })
        .onConflictDoUpdate({
          target: featureKeySequences.trainId,
          set: {
            lastNumber: sql`${featureKeySequences.lastNumber} + 1`,
            updatedBy: actor,
          },
        })
        .returning({ lastNumber: featureKeySequences.lastNumber }),
      'Feature key sequence',
    );
    const key = formatAutoFeatureKey(lastNumber);
    const collision = await db.$count(
      features,
      and(
        eq(features.trainId, trainId),
        sql`lower(trim(${features.featureKey})) = lower(${key})`,
      ),
    );
    if (!collision) return key;
  }
}

async function insertRevision(
  db: PgliteDatabase,
  featureId: string,
  revisionNumber: number,
  {
    value,
    unit,
    note,
  }: { value: number; unit: HighLevelEstimateUnit; note?: string | null },
  actor: string,
) {
  const row = requireRecord(
    await db
      .insert(featureEstimateRevisions)
      .values({
        featureId,
        revisionNumber,
        estimateValue: String(value),
        estimateUnit: unit,
        note,
        createdBy: actor,
        updatedBy: actor,
      })
      .returning(),
    'Estimate revision',
  );
  return mapEstimate(row);
}

export async function createFeature(
  db: PgliteDatabase,
  input: unknown,
  options: ActorOptions = {},
) {
  const { initialEstimate, featureKey, ...data } = validate(
    CreateFeatureSchema,
    input,
  );
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      const project = await findProject(tx, data.projectId);
      await requireActiveArt(tx, project.trainId);
      await checkOwnership(
        tx,
        project.trainId,
        project,
        data.owningTeamId,
        data.piId,
      );
      const key =
        featureKey ?? (await nextFeatureKey(tx, project.trainId, actor));
      const row = requireRecord(
        await tx
          .insert(features)
          .values({
            ...data,
            trainId: project.trainId,
            featureKey: key,
            createdBy: actor,
            updatedBy: actor,
          })
          .returning({ id: features.id }),
        'Feature',
      );
      await tx.insert(featureHistoryEvents).values({
        featureId: row.id,
        eventType: 'created',
        summary: 'Created ' + key,
        recordedBy: actor,
      });
      if (initialEstimate)
        await insertRevision(tx, row.id, 1, initialEstimate, actor);
      return readFeatureDetail(tx, row.id);
    },
    duplicateFeature,
  );
}

export async function updateFeature(
  db: PgliteDatabase,
  featureId: string,
  input: unknown,
  options: ActorOptions = {},
): Promise<FeatureDetail> {
  return (await updateFeatureWithImpact(db, featureId, input, options)).feature;
}

export async function updateFeatureWithImpact(
  db: PgliteDatabase,
  featureId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  const { expectedImpactPreviewRevision, ...data } = validate(
    UpdateFeatureSchema,
    input,
  );
  return writeOrganization(
    db,
    async (tx) => {
      const current = requireRecord(
        await tx
          .select()
          .from(features)
          .where(eq(features.id, id))
          .for('update'),
        'Feature',
      );
      await requireActiveArt(tx, current.trainId);
      const project = await findProject(
        tx,
        data.projectId ?? current.projectId,
      );
      await checkOwnership(
        tx,
        current.trainId,
        project,
        data.owningTeamId ?? current.owningTeamId,
        data.piId ?? current.piId,
        current,
      );
      if (data.owningTeamId && data.owningTeamId !== current.owningTeamId)
        await guardWorkItemReferences(
          tx,
          eq(workItems.featureId, id),
          'Feature',
        );

      const changingProject = project.id !== current.projectId;
      const changingPi = data.piId !== undefined && data.piId !== current.piId;
      const changingTeam =
        data.owningTeamId !== undefined &&
        data.owningTeamId !== current.owningTeamId;
      const leavingBrief = changingPi || changingTeam;
      const snapshot =
        changingProject || leavingBrief || expectedImpactPreviewRevision
          ? await featureSnapshot(tx, current, leavingBrief, true)
          : null;
      if (
        expectedImpactPreviewRevision &&
        expectedImpactPreviewRevision !== snapshot?.previewRevision
      )
        throw new ConflictError(
          'Feature or associated work items changed since preview. Review the updated impact before confirming.',
        );
      const actor = options.actor
        ? resolveActor(options.actor)
        : await resolveWorkItemActor(tx);
      await tx
        .update(features)
        .set({ ...data, updatedBy: actor })
        .where(eq(features.id, id));
      if (leavingBrief && snapshot) {
        const summary = 'Feature ' + current.featureKey + ' moved out of scope';
        await reconcileObjectiveFeaturesForFeatureInTx(tx, id);
        await reconcileRiskLinksForTargetsInTx(
          tx,
          'feature',
          [id],
          actor,
          summary,
        );
        await reconcileRiskLinksForTargetsInTx(
          tx,
          'work_item',
          snapshot.inherited.items,
          actor,
          summary,
          'moved',
        );
        await reconcileIrrelevantDependencyRiskLinksInTx(
          tx,
          snapshot.inherited.internal,
          snapshot.inherited.external,
          actor,
          summary,
        );
      }
      const events: (typeof featureHistoryEvents.$inferInsert)[] = [];
      const event = (
        eventType: (typeof featureHistoryEvents.$inferSelect)['eventType'],
        summary: string,
        payloadJson: Record<string, unknown>,
      ) =>
        events.push({
          featureId: id,
          eventType,
          summary,
          recordedBy: actor,
          payloadJson,
        });
      const children = snapshot?.children ?? [];
      const impactSummary = {
        movedWorkItemCount: 0,
        resetPlacementCount: 0,
        mismatchedPiWorkItemCount: 0,
      };
      if (changingProject) {
        const moved = children.filter((c) => c.projectId !== project.id);
        await reconcileFeatureWorkItems(tx, [id], project.id, actor);
        await invalidateWorkItemBoardPlacementsInTx(
          tx,
          moved.map((c) => c.id),
        );
        await invalidateFeatureBoardPlacementsInTx(tx, [id]);
        impactSummary.movedWorkItemCount = moved.length;
        impactSummary.resetPlacementCount = snapshot!.placements.length;
        event('project_changed', 'Changed Project to ' + project.name, {
          fromProjectId: current.projectId,
          toProjectId: project.id,
          ...impactSummary,
        });
      }
      if (changingPi) {
        impactSummary.mismatchedPiWorkItemCount = children.filter(
          (c) => !c.isRemoved && c.piId !== null && c.piId !== data.piId,
        ).length;
        event('pi_changed', 'Moved Feature to another PI', {
          fromPiId: current.piId,
          toPiId: data.piId,
        });
      }
      if (
        data.targetDate !== undefined &&
        data.targetDate !== current.targetDate
      )
        event('target_date_changed', 'Changed target date', {
          before: current.targetDate,
          after: data.targetDate,
        });
      if (data.owningTeamId && data.owningTeamId !== current.owningTeamId)
        event('team_changed', 'Changed owning Team', {
          before: current.owningTeamId,
          after: data.owningTeamId,
        });
      const fields = (
        ['featureKey', 'name', 'description', 'colorToken'] as const
      ).filter((k) => data[k] !== undefined && data[k] !== current[k]);
      if (fields.length)
        event('details_updated', 'Updated Feature details', { fields });
      if (events.length) await tx.insert(featureHistoryEvents).values(events);
      return { feature: await readFeatureDetail(tx, id), impactSummary };
    },
    duplicateFeature,
  );
}

export async function deleteFeature(
  db: PgliteDatabase,
  featureId: string,
  input: unknown = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  const { expectedImpactPreviewRevision } = validate(
    DeleteFeatureSchema,
    input,
  );
  return writeOrganization(
    db,
    async (tx) => {
      const current = requireRecord(
        await tx
          .select()
          .from(features)
          .where(eq(features.id, id))
          .for('update'),
        'Feature',
      );
      await requireActiveArt(tx, current.trainId);
      await guardWorkItemReferences(tx, eq(workItems.featureId, id), 'Feature');
      const snapshot = await featureSnapshot(tx, current, true, true);
      if (
        expectedImpactPreviewRevision
          ? expectedImpactPreviewRevision !== snapshot.previewRevision
          : snapshot.affectedObjectives.length || snapshot.affectedRisks.length
      )
        throw new ConflictError(
          'Deleting this Feature affects PI objectives or risks. Review the current impact before confirming.',
        );
      await reconcileRiskLinksForTargetsInTx(
        tx,
        'feature',
        [id],
        await resolveWorkItemActor(tx),
        'Feature ' + current.featureKey + ' deleted',
      );
      await invalidateFeatureBoardPlacementsInTx(tx, [id]);
      await tx.delete(features).where(eq(features.id, id));
      return { deletedId: id };
    },
    'This Feature is referenced by other records.',
  );
}

export async function addFeatureEstimateRevision(
  db: PgliteDatabase,
  featureId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  const data = validate(CreateEstimateRevisionSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      const current = requireRecord(
        await tx
          .select()
          .from(features)
          .where(eq(features.id, id))
          .for('update'),
        'Feature',
      );
      await requireActiveArt(tx, current.trainId);
      const [number] = await tx
        .select({ latest: max(featureEstimateRevisions.revisionNumber) })
        .from(featureEstimateRevisions)
        .where(eq(featureEstimateRevisions.featureId, id));
      const revision = await insertRevision(
        tx,
        id,
        (number?.latest ?? 0) + 1,
        data,
        actor,
      );
      await tx
        .update(features)
        .set({ updatedBy: actor })
        .where(eq(features.id, id));
      return { revision, feature: await readFeatureDetail(tx, id) };
    },
    'The Estimate History changed. Reload the Feature and try again.',
  );
}

export async function updateLatestEstimateRevision(
  db: PgliteDatabase,
  featureId: string,
  revisionId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  validate(IdPathSchema, { id: revisionId });
  const { value, unit, note } = validate(UpdateEstimateRevisionSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx.select().from(features).where(eq(features.id, id)).for('update'),
      'Feature',
    );
    await requireActiveArt(tx, current.trainId);
    const filter = eq(featureEstimateRevisions.featureId, id);
    const existing = requireRecord(
      await tx
        .select()
        .from(featureEstimateRevisions)
        .where(and(filter, eq(featureEstimateRevisions.id, revisionId))),
      'Estimate revision',
    );
    const [number] = await tx
      .select({ latest: max(featureEstimateRevisions.revisionNumber) })
      .from(featureEstimateRevisions)
      .where(filter);
    if (existing.revisionNumber !== number?.latest)
      throw new ConflictError(
        'Only the latest estimate revision can be edited.',
      );
    const [revision] = await tx
      .update(featureEstimateRevisions)
      .set({
        estimateValue: value === undefined ? undefined : String(value),
        estimateUnit: unit,
        note,
        updatedAt: new Date(
          Math.max(Date.now(), existing.updatedAt.getTime() + 1),
        ),
        updatedBy: actor,
      })
      .where(eq(featureEstimateRevisions.id, revisionId))
      .returning();
    await tx
      .update(features)
      .set({ updatedBy: actor })
      .where(eq(features.id, id));
    return {
      revision: mapEstimate(revision!),
      feature: await readFeatureDetail(tx, id),
    };
  });
}

function readLinkedObjectives(tx: Tx, featureId: string) {
  return tx
    .select({
      id: piObjectives.id,
      text: piObjectives.text,
      commitment: piObjectives.commitment,
      bvPlanned: piObjectives.bvPlanned,
    })
    .from(piObjectiveFeatures)
    .innerJoin(
      piObjectives,
      eq(piObjectives.id, piObjectiveFeatures.objectiveId),
    )
    .where(eq(piObjectiveFeatures.featureId, featureId))
    .orderBy(
      asc(piObjectives.sortOrder),
      asc(piObjectives.createdAt),
      asc(piObjectives.id),
    );
}

// Stories without their own PI follow the Feature, so their risk links and
// those of their dependencies leave the Team PI with it.
async function readBriefImpact(
  tx: Tx,
  featureId: string,
  items: string[],
  lock: boolean,
) {
  const internal = new Set<string>();
  const external = new Set<string>();
  for (const id of items) {
    for (const dep of await linkedInternalIdsInTx(tx, id)) internal.add(dep);
    for (const dep of await linkedExternalIdsInTx(tx, id)) external.add(dep);
  }
  const inherited = {
    items,
    internal: [...internal],
    external: [...external],
  };
  const risks = new Map<string, FeatureLinkedRiskSummary>();
  for (const risk of await listRisksLinkedToTargetInTx(
    tx,
    'feature',
    featureId,
  ))
    risks.set(risk.id, risk);
  for (const { riskId, riskKey, title, roamStatus } of items.length
    ? await affectedWorkItemRisksInTx(
        tx,
        items,
        inherited.internal,
        inherited.external,
        'move',
        lock,
      )
    : [])
    risks.set(riskId, { id: riskId, riskKey, title, roamStatus });
  return {
    inherited,
    affectedObjectives: await readLinkedObjectives(tx, featureId),
    affectedRisks: [...risks.values()].sort((a, b) =>
      a.id.localeCompare(b.id, 'en'),
    ),
  };
}

async function featureSnapshot(
  tx: Tx,
  feature: Feature,
  leavingBrief: boolean,
  lock = false,
) {
  const { id, projectId, owningTeamId, piId, updatedAt } = feature;
  const childQuery = tx
    .select({
      id: workItems.id,
      projectId: workItems.projectId,
      piId: workItems.piId,
      sprintId: workItems.sprintId,
      isRemoved: workItems.isRemoved,
      mutationVersion: workItems.mutationVersion,
      workItemKey: workItems.workItemKey,
      title: workItems.title,
    })
    .from(workItems)
    .where(eq(workItems.featureId, id))
    .orderBy(asc(workItems.id));
  const children = await (lock ? childQuery.for('update') : childQuery);
  const p = boardPlacements;
  const placementQuery = tx
    .select({
      id: p.id,
      boardInstanceId: p.boardInstanceId,
      subjectType: p.subjectType,
      subjectId: p.subjectId,
      visualLaneKey: p.visualLaneKey,
      xPx: p.xPx,
      yPx: p.yPx,
      updatedAt: p.updatedAt,
    })
    .from(p)
    .where(
      or(
        and(eq(p.subjectType, 'feature'), eq(p.subjectId, id)),
        and(
          eq(p.subjectType, 'work_item'),
          inArray(
            p.subjectId,
            children.map((c) => c.id),
          ),
        ),
      ),
    )
    .orderBy(asc(p.id));
  const placements = await (lock
    ? placementQuery.for('update')
    : placementQuery);
  const impact = leavingBrief
    ? await readBriefImpact(
        tx,
        id,
        children.filter((c) => c.piId === null).map((c) => c.id),
        lock,
      )
    : {
        inherited: { items: [], internal: [], external: [] },
        affectedObjectives: [],
        affectedRisks: [],
      };
  const { affectedObjectives, affectedRisks } = impact;
  const revisions = children.map(
    ({ id, projectId, piId, sprintId, isRemoved, mutationVersion }) => ({
      id,
      projectId,
      piId,
      sprintId,
      isRemoved,
      mutationVersion,
    }),
  );
  const previewRevision = createHash('sha256')
    .update(
      JSON.stringify({
        id,
        projectId,
        owningTeamId,
        piId,
        updatedAt,
        children: revisions,
        placements,
        affectedObjectives,
        affectedRisks,
      }),
    )
    .digest('hex');
  return { children, placements, previewRevision, ...impact };
}

export async function previewFeatureChangeImpact(
  db: PgliteDatabase,
  featureId: string,
  input: unknown,
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  const {
    targetProjectId: projectId,
    targetPiId: piId,
    targetTeamId: teamId,
    action,
  } = validate(FeatureImpactQuerySchema, input);
  return db.transaction(
    async (tx) => {
      const f = requireRecord(
        await readFeatureRows(tx, eq(features.id, id)),
        'Feature',
      );
      await requireActiveArt(tx, f.trainId);
      const project = await findProject(tx, projectId ?? f.projectId);
      await checkOwnership(
        tx,
        f.trainId,
        project,
        teamId ?? f.owningTeamId,
        piId ?? f.piId,
        f,
      );
      const {
        children,
        placements,
        previewRevision,
        affectedObjectives,
        affectedRisks,
      } = await featureSnapshot(
        tx,
        f,
        action === 'delete' ||
          (piId !== undefined && piId !== f.piId) ||
          (teamId !== undefined && teamId !== f.owningTeamId),
      );
      const moved = children.filter((c) => c.projectId !== project.id);
      const removed = moved.filter((c) => c.isRemoved).length;
      const projectChange = projectId
        ? {
            fromProjectId: f.projectId,
            fromProjectName: f.projectName,
            toProjectId: project.id,
            toProjectName: project.name,
            affectedWorkItemCount: moved.length,
            activeAffectedWorkItemCount: moved.length - removed,
            removedAffectedWorkItemCount: removed,
            boardPlacementResetCount:
              project.id === f.projectId ? 0 : placements.length,
            sampleItems: moved
              .slice(0, 5)
              .map(({ id, workItemKey, title, isRemoved }) => ({
                id,
                workItemKey,
                title,
                isRemoved,
              })),
          }
        : null;
      let piChange = null;
      if (piId) {
        const mismatched = children.filter(
          (c) => !c.isRemoved && c.piId !== null && c.piId !== piId,
        );
        const target = requireRecord(
          await tx.select().from(pis).where(eq(pis.id, piId)),
          'PI',
        );
        const sampleItems = await tx
          .select({
            id: workItems.id,
            workItemKey: workItems.workItemKey,
            title: workItems.title,
            sprintName: iterations.name,
            piName: pis.name,
          })
          .from(workItems)
          .innerJoin(pis, eq(pis.id, workItems.piId))
          .leftJoin(iterations, eq(iterations.id, workItems.sprintId))
          .where(
            inArray(
              workItems.id,
              mismatched.slice(0, 5).map((c) => c.id),
            ),
          )
          .orderBy(asc(workItems.id));
        piChange = {
          fromPiId: f.piId,
          fromPiName: f.piName,
          toPiId: piId,
          toPiName: target.name,
          mismatchedWorkItemCount: mismatched.length,
          sampleItems,
        };
      }
      return {
        featureId: id,
        featureKey: f.featureKey,
        previewRevision,
        projectChange,
        piChange,
        affectedObjectives,
        affectedRisks,
      };
    },
    { accessMode: 'read only' },
  );
}

async function actorDirectory(tx: Tx, actors: string[]) {
  const ids = [
    ...new Set(
      actors.filter((a) => a.startsWith('member:')).map((a) => a.slice(7)),
    ),
  ];
  const rows = await tx
    .select({
      id: members.id,
      fullName: members.fullName,
      initials: members.initials,
      avatarColor: members.avatarColor,
      recordStatus: members.recordStatus,
    })
    .from(members)
    .where(inArray(members.id, ids));
  return new Map(rows.map((m) => [m.id, m]));
}
function commentView(
  row: typeof featureComments.$inferSelect,
  directory: Awaited<ReturnType<typeof actorDirectory>>,
) {
  const author = row.createdBy.startsWith('member:')
    ? directory.get(row.createdBy.slice(7))
    : undefined;
  return {
    id: row.id,
    body: row.body,
    authorName: formatActorDisplay(row.createdBy, directory),
    authorInitials: author?.initials ?? 'SM',
    authorAvatarColor: author?.avatarColor ?? '#1A1B22',
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function addFeatureComment(
  db: PgliteDatabase,
  featureId: string,
  input: unknown,
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  const { body } = validate(CreateFeatureCommentSchema, input);
  return writeOrganization(db, async (tx) => {
    const feature = requireRecord(
      await tx.select().from(features).where(eq(features.id, id)).for('update'),
      'Feature',
    );
    await requireActiveArt(tx, feature.trainId);
    const actor = await resolveWorkItemActor(tx);
    const row = requireRecord(
      await tx
        .insert(featureComments)
        .values({ featureId: id, body, createdBy: actor, updatedBy: actor })
        .returning(),
      'Comment',
    );
    return { comment: commentView(row, await actorDirectory(tx, [actor])) };
  });
}

export async function getFeaturePage(
  db: PgliteDatabase,
  featureId: string,
  options: { today?: string; tz?: string } = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  return db.transaction(
    async (tx) => {
      const { today } = await resolveOperatorToday(tx, options.tz, options);
      const feature = await readFeatureDetail(tx, id);
      const train = requireRecord(
        await tx.select().from(trains).where(eq(trains.id, feature.trainId)),
        'ART',
      );
      const team = requireRecord(
        await tx.select().from(teams).where(eq(teams.id, feature.owningTeamId)),
        'Team',
      );
      const activeSprints = await tx
        .select()
        .from(iterations)
        .where(
          and(
            eq(iterations.piId, feature.piId),
            eq(iterations.recordStatus, 'active'),
          ),
        )
        .orderBy(asc(iterations.startDate), asc(iterations.id));
      const sprints = activeSprints.map((s) => {
        const schedule = computeTeamIterationSchedule(
          s,
          team.id,
          team.sprintOffsetWorkdays,
        );
        return {
          ...schedule,
          isCurrent:
            schedule.scheduledStartDate <= today &&
            today <= schedule.scheduledEndDate,
        };
      });
      const rows = await tx
        .select({
          id: workItems.id,
          workItemKey: workItems.workItemKey,
          itemType: workItems.itemType,
          title: workItems.title,
          sprintId: workItems.sprintId,
          sprintName: iterations.name,
          piId: workItems.piId,
          piName: pis.name,
          sizeSp: workItems.sizeSp,
          stateName: workflowStates.name,
          stateType: workflowStates.stateType,
          stateColor: workflowStates.color,
          owner: {
            id: members.id,
            fullName: members.fullName,
            initials: members.initials,
            avatarColor: members.avatarColor,
          },
        })
        .from(workItems)
        .innerJoin(workflowStates, eq(workflowStates.id, workItems.stateId))
        .leftJoin(iterations, eq(iterations.id, workItems.sprintId))
        .leftJoin(pis, eq(pis.id, workItems.piId))
        .leftJoin(members, eq(members.id, workItems.ownerId))
        .where(and(eq(workItems.featureId, id), eq(workItems.isRemoved, false)))
        .orderBy(asc(iterations.startDate), asc(workItems.backlogRank));
      const stories = rows.map((r) => ({
        ...r,
        isRemoved: false,
        hasPiMismatch: r.piId !== null && r.piId !== feature.piId,
      }));
      const comments = await tx
        .select()
        .from(featureComments)
        .where(eq(featureComments.featureId, id))
        .orderBy(asc(featureComments.createdAt), asc(featureComments.id));
      const events = await tx
        .select()
        .from(featureHistoryEvents)
        .where(eq(featureHistoryEvents.featureId, id));
      const entries = events.map((e) => ({
        id: e.id,
        source: 'feature',
        eventType: e.eventType as string,
        summary: e.summary,
        actor: e.recordedBy,
        recordedAt: e.recordedAt.toISOString(),
      }));
      if (!events.some((e) => e.eventType === 'created'))
        entries.push({
          id: 'created:' + id,
          source: 'feature',
          eventType: 'created',
          summary: 'Created ' + feature.featureKey,
          actor: feature.createdBy,
          recordedAt: feature.createdAt,
        });
      for (const rev of feature.estimateHistory) {
        const summary = 'estimate revision ' + rev.revisionNumber;
        entries.push({
          id: 'added:' + rev.id,
          source: 'feature_estimate_revision',
          eventType: 'estimate_added',
          summary: 'Added ' + summary,
          actor: rev.createdBy,
          recordedAt: rev.createdAt,
        });
        if (rev.editedAt && rev.editedAt > rev.createdAt)
          entries.push({
            id: 'edited:' + rev.id,
            source: 'feature_estimate_revision',
            eventType: 'estimate_edited',
            summary: 'Edited ' + summary,
            actor: rev.editedBy ?? rev.createdBy,
            recordedAt: rev.editedAt,
          });
      }
      const changes = await tx
        .select({
          change: workItemStateChanges,
          key: workItems.workItemKey,
          title: workItems.title,
          state: workflowStates.name,
        })
        .from(workItemStateChanges)
        .innerJoin(workItems, eq(workItems.id, workItemStateChanges.workItemId))
        .leftJoin(
          workflowStates,
          eq(workflowStates.id, workItemStateChanges.toStateId),
        )
        .where(eq(workItems.featureId, id));
      for (const { change, key, title, state } of changes)
        entries.push({
          id: change.id,
          source: 'work_item_state_change',
          eventType: 'state_changed',
          summary:
            'Moved ' + key + ' ' + title + ' to ' + (state ?? 'Removed') + '.',
          actor: change.changedBy,
          recordedAt: change.changedAt.toISOString(),
        });
      const directory = await actorDirectory(tx, [
        feature.createdBy,
        feature.updatedBy,
        ...entries.map((e) => e.actor),
        ...comments.map((c) => c.createdBy),
      ]);
      const history = entries
        .sort(
          (a, b) =>
            b.recordedAt.localeCompare(a.recordedAt) ||
            a.id.localeCompare(b.id),
        )
        .map((e) => ({
          ...e,
          actorName: formatActorDisplay(e.actor, directory),
        }));
      const pickerOptions = {
        projects: await tx
          .select({
            id: projects.id,
            name: projects.name,
            color: projects.color,
          })
          .from(projects)
          .where(eq(projects.trainId, feature.trainId))
          .orderBy(asc(projects.name)),
        teams: await tx
          .select({
            id: teams.id,
            name: teams.name,
            recordStatus: teams.recordStatus,
          })
          .from(teams)
          .where(eq(teams.trainId, feature.trainId))
          .orderBy(asc(teams.name)),
        pis: await tx
          .select({
            id: pis.id,
            name: pis.name,
            recordStatus: pis.recordStatus,
          })
          .from(pis)
          .where(eq(pis.trainId, feature.trainId))
          .orderBy(asc(pis.startDate)),
      };
      return {
        today,
        dependencies: await readFeatureDependenciesInTx(tx, id, today),
        linkedObjectives: await readLinkedObjectives(tx, id),
        linkedRisks: await listRisksLinkedToTargetInTx(tx, 'feature', id),
        feature: {
          ...feature,
          artName: train.name,
          createdByName: formatActorDisplay(feature.createdBy, directory),
          updatedByName: formatActorDisplay(feature.updatedBy, directory),
          estimateHistory: feature.estimateHistory.map((r) => ({
            ...r,
            createdByName: formatActorDisplay(r.createdBy, directory),
          })),
        },
        stories,
        status: deriveFeatureStatus(stories),
        progress: computeFeatureProgress(stories, sprints),
        comments: comments.map((c) => commentView(c, directory)),
        history,
        pickerOptions,
      };
    },
    { accessMode: 'read only' },
  );
}
