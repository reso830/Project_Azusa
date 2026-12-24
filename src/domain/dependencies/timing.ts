import {
  dateRangesOverlap,
  type TeamIterationSchedule,
} from '../organization/cadence';
type Window = Pick<
  TeamIterationSchedule,
  'iterationId' | 'scheduledStartDate' | 'scheduledEndDate'
>;
type Sprint = Window & Pick<TeamIterationSchedule, 'canonicalStartDate'>;
type Item = { trainId: string; sprint: Sprint | null };
type External = {
  trainId: string;
  status: 'arrived' | 'upcoming';
  landingSprint: Pick<
    TeamIterationSchedule,
    'iterationId' | 'canonicalStartDate' | 'canonicalEndDate'
  > | null;
};
export type DependencyTimingStatus =
  'not_evaluable' | 'on_time' | 'same_sprint' | 'late';

function compareSprints(
  sameArt: boolean,
  p: Pick<Sprint, 'iterationId' | 'canonicalStartDate'>,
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
  consumer: Item,
) {
  if (external.status === 'arrived') return 'arrived';
  const p = external.landingSprint,
    s = consumer.sprint;
  if (!p || !s) return 'not_evaluable';
  // The provider has no Team offset, even after a consumer changes ART.
  return compareSprints(
    external.trainId === consumer.trainId,
    p,
    p.canonicalEndDate,
    s,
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

export function deriveInitialLandingSprintId(
  expectedDate: string | null,
  piSprints: readonly { id: string; startDate: string; endDate: string }[],
) {
  if (!expectedDate) return null;
  return (
    piSprints.find(
      (s) => s.startDate <= expectedDate && expectedDate <= s.endDate,
    )?.id ?? null
  );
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
