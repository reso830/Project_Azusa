import { and, eq, sql } from 'drizzle-orm';
import {
  formatLocalDate,
  resolveSupportedTimeZone,
} from '@/domain/calendar/iso-week';
import { computeTeamIterationSchedule } from '@/domain/organization/cadence';
import type { MoveBacklogItemResult } from '@/domain/backlog';
import {
  appMetadata,
  features,
  iterations,
  memberPreferences,
  members,
  pis,
  teams,
  trains,
} from '@/persistence/schema';
import {
  ConflictError,
  requireActive,
  requireRecord,
  ValidationError,
  type OrganizationTransaction,
} from '../organization/errors';
import {
  recordHistory,
  type WorkItem,
  type WorkItemOptions,
} from '../work-items/work-item-store';

export type SprintStartedCheck = (
  tx: OrganizationTransaction,
  teamId: string,
  sprintId: string,
) => boolean | Promise<boolean>;

export async function resolveOperatorToday(
  tx: OrganizationTransaction,
  viewerTz?: string,
  options: WorkItemOptions = {},
) {
  const [preference] = await tx
    .select({ timeZone: memberPreferences.homeTimeZone })
    .from(appMetadata)
    .innerJoin(members, eq(members.id, sql`${appMetadata.value}->>'memberId'`))
    .innerJoin(memberPreferences, eq(memberPreferences.memberId, members.id))
    .where(
      and(
        eq(appMetadata.key, 'local_operator_member_id'),
        eq(members.recordStatus, 'active'),
      ),
    );
  const timeZone =
    resolveSupportedTimeZone(preference?.timeZone) ??
    resolveSupportedTimeZone(viewerTz) ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    today:
      options.today ??
      formatLocalDate(new Date(), timeZone).replaceAll('/', '-'),
    timeZone,
  };
}

export async function assertSprintMutableForBacklog(
  tx: OrganizationTransaction,
  teamId: string,
  sprintId: string | null,
  options: WorkItemOptions = {},
) {
  if (sprintId && (await options.isSprintStarted?.(tx, teamId, sprintId)))
    throw new ConflictError(
      'This Sprint has started. Use Team Sprint replanning to change its scope.',
    );
}

export function assertSprintNotEndedForAssignment(
  sprint: Parameters<typeof computeTeamIterationSchedule>[0],
  teamOffsetWorkdays: -1 | 0 | 1,
  today: string,
) {
  if (
    computeTeamIterationSchedule(sprint, null, teamOffsetWorkdays)
      .scheduledEndDate < today
  )
    throw new ConflictError(
      'This Sprint has ended. Choose a Current or Upcoming Sprint.',
    );
}

export async function validateSprintAssignment(
  tx: OrganizationTransaction,
  item: Pick<WorkItem, 'teamId' | 'trainId'>,
  sprintId: string,
  options: WorkItemOptions,
) {
  const sprint = requireRecord(
    await tx.select().from(iterations).where(eq(iterations.id, sprintId)),
    'Sprint',
  );
  const pi = requireRecord(
    await tx.select().from(pis).where(eq(pis.id, sprint.piId)),
    'PI',
  );
  if (pi.trainId !== item.trainId)
    throw new ValidationError('PI must belong to this ART.');
  requireActive(sprint, 'Sprint');
  requireActive(pi, 'PI');
  requireActive(
    requireRecord(
      await tx.select().from(trains).where(eq(trains.id, item.trainId)),
      'ART',
    ),
    'ART',
  );
  const team = requireRecord(
    await tx.select().from(teams).where(eq(teams.id, item.teamId)),
    'Team',
  );
  const { today } = await resolveOperatorToday(tx, options.tz, options);
  assertSprintNotEndedForAssignment(sprint, team.sprintOffsetWorkdays, today);
  return sprint.piId;
}

export async function sprintAdvisoryWarnings(
  tx: OrganizationTransaction,
  featureId: string | null,
  piId: string | null,
): Promise<MoveBacklogItemResult['advisoryWarnings']> {
  if (!featureId || !piId) return [];
  const [feature] = await tx
    .select({ piId: features.piId, key: features.featureKey, piName: pis.name })
    .from(features)
    .innerJoin(pis, eq(pis.id, features.piId))
    .where(eq(features.id, featureId));
  return feature && feature.piId !== piId
    ? [
        {
          code: 'FEATURE_PI_MISMATCH',
          message: `Feature ${feature.key} is planned in ${feature.piName}.`,
        },
      ]
    : [];
}

export async function applySprintChangeInTx(
  tx: OrganizationTransaction,
  item: WorkItem,
  nextSprintId: string | null,
  actor: string,
  options: WorkItemOptions & {
    skipHistoryWrite?: boolean;
    requestedStretch?: boolean;
  } = {},
) {
  if (nextSprintId === item.sprintId) {
    return {
      changed: false,
      patch: {},
      stretchWasReset: false,
      summary: undefined,
      advisoryWarnings: [],
    } as const;
  }
  await assertSprintMutableForBacklog(tx, item.teamId, item.sprintId, options);
  await assertSprintMutableForBacklog(tx, item.teamId, nextSprintId, options);
  const piId =
    nextSprintId === null
      ? item.piId
      : await validateSprintAssignment(tx, item, nextSprintId, options);
  const stretchWasReset =
    item.commitmentType === 'stretch' || options.requestedStretch === true;
  const patch = {
    sprintId: nextSprintId,
    piId,
    ...(stretchWasReset
      ? { commitmentType: 'committed' as const, stretchReason: null }
      : {}),
  };
  const summary = stretchWasReset
    ? 'Sprint changed; Stretch reset to Committed'
    : 'Sprint changed';
  if (!options.skipHistoryWrite)
    await recordHistory(tx, item.id, actor, 'planning_changed', summary, {
      changes: {
        sprintId: { before: item.sprintId, after: nextSprintId },
        piId: { before: item.piId, after: piId },
        ...(stretchWasReset
          ? {
              commitmentType: {
                before: item.commitmentType,
                after: 'committed',
              },
              stretchReason: { before: item.stretchReason, after: null },
            }
          : {}),
      },
    });
  return {
    changed: true,
    patch,
    stretchWasReset,
    summary,
    advisoryWarnings: await sprintAdvisoryWarnings(tx, item.featureId, piId),
  } as const;
}
