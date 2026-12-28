import {
  dateRangesOverlap,
  type TeamIterationSchedule,
} from '../organization/cadence';
type Window = Pick<
  TeamIterationSchedule,
  'iterationId' | 'scheduledStartDate' | 'scheduledEndDate'
>;
type Sprint = Window & Pick<TeamIterationSchedule, 'canonicalStartDate'>;
type SprintOrder = Pick<Sprint, 'iterationId' | 'canonicalStartDate'>;
type Landing = SprintOrder & { canonicalEndDate: string };
type Item = { trainId: string; sprint: Sprint | null };
type Direction = 'predecessor' | 'successor';
type External = {
  direction?: Direction;
  trainId: string;
  status: 'arrived' | 'upcoming';
  landingSprint: Landing | null;
};
export type DependencyTimingStatus =
  'not_evaluable' | 'on_time' | 'same_sprint' | 'late';

function compareSprints(
  sameArt: boolean,
  p: SprintOrder,
  end: string,
  s: Sprint,
): DependencyTimingStatus {
  if (sameArt) {
    if (p.iterationId === s.iterationId) return 'same_sprint';
    return p.canonicalStartDate < s.canonicalStartDate ? 'on_time' : 'late';
  }
  if (end < s.scheduledStartDate) return 'on_time';
  return end > s.scheduledEndDate ? 'late' : 'same_sprint';
}

export function evaluateInternalDependencyTiming(
  predecessor: Item,
  successor: Item,
): DependencyTimingStatus {
  const p = predecessor.sprint,
    s = successor.sprint;
  if (!p || !s) return 'not_evaluable';
  return compareSprints(
    predecessor.trainId === successor.trainId,
    p,
    p.scheduledEndDate,
    s,
  );
}
export function evaluateExternalSprintTiming(
  external: External,
  item: Item,
): DependencyTimingStatus | 'arrived' {
  const outgoing = external.direction === 'successor';
  if (!outgoing && external.status === 'arrived') return 'arrived';
  const landing = external.landingSprint;
  if (!landing || !item.sprint) return 'not_evaluable';
  const sameArt = external.trainId === item.trainId;
  // Outside parties always use canonical dates, whichever end they occupy.
  if (outgoing) {
    if (
      sameArt &&
      item.sprint.canonicalStartDate === landing.canonicalStartDate
    )
      return 'same_sprint';
    return compareSprints(sameArt, item.sprint, item.sprint.scheduledEndDate, {
      ...landing,
      scheduledStartDate: landing.canonicalStartDate,
      scheduledEndDate: landing.canonicalEndDate,
    });
  }
  return compareSprints(
    sameArt,
    landing,
    landing.canonicalEndDate,
    item.sprint,
  );
}
const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
export function evaluateExternalCalendarStatus(
  {
    status,
    expectedDate,
  }: { status: External['status']; expectedDate: string | null },
  today: string,
) {
  if (status === 'arrived')
    return { state: 'arrived', tone: 'green', label: 'Arrived' } as const;
  const date = expectedDate ? shortDate.format(new Date(expectedDate)) : null;
  if (expectedDate && expectedDate < today)
    return { state: 'late', tone: 'red', label: 'Late · ' + date } as const;
  return {
    state: 'upcoming',
    tone: 'amber',
    label: date ? 'Due ' + date : 'Upcoming',
  } as const;
}

export function evaluateExternalBriefStatus(
  external: External & {
    expectedDate: string | null;
    landingSprint: (Landing & { name: string }) | null;
  },
  item: Item & { sprint: (Sprint & { name: string }) | null },
  today: string,
) {
  const sprintTimingStatus = evaluateExternalSprintTiming(external, item);
  const landingSprintName = external.landingSprint?.name ?? null;
  const local = item.sprint?.name ?? null;
  const { expectedDate } = external;
  const shared = { sprintTimingStatus, landingSprintName, expectedDate };
  if (external.direction === 'successor' && sprintTimingStatus !== 'arrived') {
    const [statusLabel, statusTone] = (
      {
        on_time: ['On time', 'green'],
        same_sprint: ['Same Sprint', 'amber'],
        late: [`Late · ${local}`, 'red'],
        not_evaluable: ['Not evaluable', 'muted'],
      } as const
    )[sprintTimingStatus];
    return {
      ...shared,
      targetSprintName: landingSprintName,
      calendarStatus: null,
      statusTooltip: null,
      statusKind: sprintTimingStatus,
      statusLabel,
      statusTone,
    };
  }
  const calendarStatus = evaluateExternalCalendarStatus(external, today);
  const late = sprintTimingStatus === 'late';
  const expected = expectedDate
    ? 'Expected ' + shortDate.format(new Date(expectedDate))
    : 'No expected date';
  const urgency = calendarStatus.state === 'late' ? ' (overdue)' : '';
  const timing = late
    ? `Landing Sprint ${landingSprintName} is after required Sprint ${local}`
    : `Landing Sprint ${landingSprintName ?? '—'} · Required Sprint ${local ?? '—'}`;
  return {
    ...shared,
    targetSprintName: local,
    calendarStatus,
    statusKind: late ? 'late' : calendarStatus.state,
    statusLabel: late ? `Late · ${landingSprintName}` : calendarStatus.label,
    statusTone: late ? 'red' : calendarStatus.tone,
    statusTooltip: `${expected}${urgency} · ${timing}`,
  } as const;
}

type DatedSprint = { id: string; startDate: string; endDate: string };
export function deriveInitialLandingSprintId(
  expectedDate: string | null,
  piSprints: readonly DatedSprint[],
) {
  if (!expectedDate) return null;
  return (
    piSprints.find(
      (s) => s.startDate <= expectedDate && expectedDate <= s.endDate,
    )?.id ?? null
  );
}

export function deriveLandingSprintIdAcrossArt(
  expectedDate: string,
  active: readonly (DatedSprint & { piId: string })[],
  archived: readonly DatedSprint[],
) {
  if (deriveInitialLandingSprintId(expectedDate, archived) !== null)
    return null;
  const containing = deriveInitialLandingSprintId(expectedDate, active);
  if (containing !== null) return containing;
  let prev: (typeof active)[number] | undefined;
  let next: (typeof active)[number] | undefined;
  for (const sprint of active) {
    if (
      sprint.endDate < expectedDate &&
      (!prev || sprint.endDate > prev.endDate)
    )
      prev = sprint;
    if (
      sprint.startDate > expectedDate &&
      (!next || sprint.startDate < next.startDate)
    )
      next = sprint;
  }
  return prev && prev.piId === next?.piId ? prev.id : null;
}

// Callers supply the owning ART's active Sprint/PI schedules only.
export function deriveUndatedLandingSprintId(
  direction: Direction,
  linkedItems: readonly {
    isRemoved: boolean;
    sprint: SprintOrder | null;
  }[],
) {
  let chosen: SprintOrder | null = null;
  for (const { isRemoved, sprint } of linkedItems) {
    if (isRemoved || !sprint) continue;
    const earlier =
      chosen &&
      (sprint.canonicalStartDate === chosen.canonicalStartDate
        ? sprint.iterationId < chosen.iterationId
        : sprint.canonicalStartDate < chosen.canonicalStartDate);
    if (!chosen || earlier === (direction === 'predecessor')) chosen = sprint;
  }
  return chosen?.iterationId ?? null;
}

function range(s: Window) {
  return { startDate: s.scheduledStartDate, endDate: s.scheduledEndDate };
}
export function resolveMirrorSprintIndex(
  sourceSprint: Window | null,
  boardSprints: readonly Window[],
  sameArt: boolean,
) {
  if (!sourceSprint) return null;
  const source = range(sourceSprint);
  let latest: number | null = null;
  for (const [index, sprint] of boardSprints.entries()) {
    if (sameArt) {
      if (sprint.iterationId === sourceSprint.iterationId) return index;
    } else if (dateRangesOverlap(source, range(sprint))) {
      if (source.endDate <= sprint.scheduledEndDate) return index;
      latest = index;
    }
  }
  return latest;
}
