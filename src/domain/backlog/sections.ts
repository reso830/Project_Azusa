import { computeTeamIterationSchedule } from '../organization/cadence';
import type { WorkflowState } from '../work-items/constants';
import { computeRowFlags, type BacklogFlagSource } from './flags';
import type {
  BacklogCarryOverInfo,
  BacklogFlagSummary,
  BacklogRow,
  BacklogSection,
  BacklogSectionKind,
} from './read-models';
import type { GetBacklogQuery } from './schemas';

type SectionHeader = Pick<
  BacklogSection,
  | 'key'
  | 'kind'
  | 'sprintId'
  | 'name'
  | 'scheduledStartDate'
  | 'scheduledEndDate'
  | 'sprintGoal'
  | 'isSprintStarted'
  | 'acceptsIncomingMoves'
>;

type SectionBucket = { header: SectionHeader; rows: BacklogRow[] };

type BacklogIteration = Parameters<typeof computeTeamIterationSchedule>[0] & {
  recordStatus: 'active' | 'archived';
  isSprintStarted?: boolean;
  sprintGoal?: string | null;
};

export type BacklogSourceItem = Omit<
  BacklogRow,
  'flags' | 'state' | 'carryOver'
> &
  Omit<BacklogFlagSource, 'state'> & {
    teamId: string;
    isRemoved: boolean;
    categoryKind: 'development' | 'overhead';
    state: WorkflowState | null;
    carryOver?: BacklogCarryOverInfo;
  };

export type BacklogFilters = Pick<
  GetBacklogQuery,
  'search' | 'type' | 'featureId' | 'ownerId' | 'stateId' | 'blockedOnly'
>;

type BacklogGrouping = {
  teamId: string;
  piId: string | null;
  sprintOffsetWorkdays: Parameters<typeof computeTeamIterationSchedule>[2];
  today: string;
  timeZone: string;
  iterations: readonly BacklogIteration[];
  items: readonly BacklogSourceItem[];
  filters?: BacklogFilters;
};

const sectionOrder: Record<BacklogSectionKind, number> = {
  ended_sprint: 0,
  current_sprint: 1,
  upcoming_sprint: 2,
  backlog: 3,
};

const unscheduledHeader: SectionHeader = {
  key: 'backlog',
  kind: 'backlog',
  sprintId: null,
  name: 'Backlog',
  scheduledStartDate: null,
  scheduledEndDate: null,
  sprintGoal: null,
  isSprintStarted: false,
  acceptsIncomingMoves: true,
};

export function isInBacklogSection(
  item: Pick<BacklogRow, 'sprintId' | 'piId'>,
  piId: string | null,
) {
  return item.sprintId === null && (item.piId === null || item.piId === piId);
}

function sprintSection(
  iteration: BacklogIteration,
  teamId: string,
  offset: BacklogGrouping['sprintOffsetWorkdays'],
  today: string,
): SectionHeader {
  const { scheduledStartDate, scheduledEndDate } = computeTeamIterationSchedule(
    iteration,
    teamId,
    offset,
  );
  const isSprintStarted = iteration.isSprintStarted ?? false;
  let kind: BacklogSectionKind = 'current_sprint';
  if (!isSprintStarted && scheduledEndDate < today) kind = 'ended_sprint';
  else if (!isSprintStarted && scheduledStartDate > today)
    kind = 'upcoming_sprint';
  return {
    key: iteration.id,
    kind,
    sprintId: iteration.id,
    name: iteration.name,
    scheduledStartDate,
    scheduledEndDate,
    sprintGoal: iteration.sprintGoal ?? null,
    isSprintStarted,
    acceptsIncomingMoves: kind !== 'ended_sprint' && !isSprintStarted,
  };
}

function toBacklogRow(
  item: BacklogSourceItem,
  state: WorkflowState,
  kind: BacklogSectionKind,
  today: string,
  timeZone: string,
): BacklogRow {
  return {
    id: item.id,
    workItemKey: item.workItemKey,
    itemType: item.itemType,
    title: item.title,
    backlogRank: item.backlogRank,
    mutationVersion: item.mutationVersion,
    piId: item.piId,
    sprintId: item.sprintId,
    sizeSp: item.sizeSp,
    commitmentType: item.commitmentType,
    category: item.category,
    feature: item.feature,
    state,
    owner: item.owner,
    flags: computeRowFlags({ ...item, state }, kind, today, timeZone),
    carryOver: item.carryOver ?? {
      isCarriedOver: false,
      carriedOverFromSprintId: null,
      carriedOverFromSprintName: null,
    },
    hasFeaturePiMismatch: item.hasFeaturePiMismatch,
  };
}

function matchesFilters(
  row: BacklogRow,
  filters: BacklogFilters,
  search: string,
) {
  return (
    (!search ||
      row.workItemKey.toLowerCase().includes(search) ||
      row.title.toLowerCase().includes(search)) &&
    (!filters.type || row.itemType === filters.type) &&
    (!filters.featureId || (row.feature?.id ?? 'none') === filters.featureId) &&
    (!filters.ownerId || (row.owner?.id ?? 'unassigned') === filters.ownerId) &&
    (!filters.stateId || row.state.id === filters.stateId) &&
    (!filters.blockedOnly || row.flags.isBlocked)
  );
}

function summarizeFlags(rows: readonly BacklogRow[], kind: BacklogSectionKind) {
  const flags: BacklogFlagSummary = {
    blockedCount: 0,
    agingCount: 0,
    missedTargetCount: 0,
  };
  if (kind === 'backlog') return flags;
  for (const row of rows) {
    if (row.flags.isBlocked) flags.blockedCount++;
    if (row.flags.aging) flags.agingCount++;
    if (row.flags.missedTarget) flags.missedTargetCount++;
  }
  return flags;
}

function sumSp(rows: readonly BacklogRow[]) {
  return rows.reduce((total, row) => total + (row.sizeSp ?? 0), 0);
}

export function groupBacklogSections({
  teamId,
  piId,
  sprintOffsetWorkdays,
  today,
  timeZone,
  iterations,
  items,
  filters = {},
}: BacklogGrouping): { sections: BacklogSection[]; hasActiveFilters: boolean } {
  const sprints = new Map<string, SectionBucket>();
  for (const iteration of iterations) {
    if (
      piId !== null &&
      iteration.piId === piId &&
      iteration.recordStatus === 'active'
    ) {
      sprints.set(iteration.id, {
        header: sprintSection(iteration, teamId, sprintOffsetWorkdays, today),
        rows: [],
      });
    }
  }
  const unscheduled: SectionBucket = { header: unscheduledHeader, rows: [] };
  const groupedIds = new Set<string>();
  for (const item of items) {
    if (
      item.teamId !== teamId ||
      item.isRemoved ||
      item.categoryKind !== 'development' ||
      !item.state ||
      groupedIds.has(item.id)
    )
      continue;
    const bucket =
      item.sprintId === null
        ? isInBacklogSection(item, piId)
          ? unscheduled
          : undefined
        : sprints.get(item.sprintId);
    if (!bucket) continue;
    bucket.rows.push(
      toBacklogRow(item, item.state, bucket.header.kind, today, timeZone),
    );
    groupedIds.add(item.id);
  }

  const search = filters.search?.trim().toLowerCase() ?? '';
  const hasActiveFilters = Boolean(
    search ||
    filters.type ||
    filters.featureId ||
    filters.ownerId ||
    filters.stateId ||
    filters.blockedOnly,
  );
  const buckets = [...sprints.values(), unscheduled].sort(
    (a, b) =>
      sectionOrder[a.header.kind] - sectionOrder[b.header.kind] ||
      (a.header.scheduledStartDate ?? '').localeCompare(
        b.header.scheduledStartDate ?? '',
      ) ||
      a.header.name.localeCompare(b.header.name) ||
      a.header.key.localeCompare(b.header.key),
  );
  const sections: BacklogSection[] = [];
  for (const { header, rows } of buckets) {
    if (
      header.kind === 'ended_sprint' &&
      !rows.some(({ state }) => state.slug !== 'closed')
    )
      continue;
    rows.sort(
      (a, b) =>
        Number(b.carryOver.isCarriedOver) - Number(a.carryOver.isCarriedOver) ||
        a.backlogRank - b.backlogRank,
    );
    const visible = hasActiveFilters
      ? rows.filter((row) => matchesFilters(row, filters, search))
      : rows;
    sections.push({
      ...header,
      totalCount: rows.length,
      totalSp: sumSp(rows),
      filteredCount: visible.length,
      filteredSp: sumSp(visible),
      flags: summarizeFlags(rows, header.kind),
      items: visible,
    });
  }
  return { sections, hasActiveFilters };
}
