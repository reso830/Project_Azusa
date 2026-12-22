export type FeatureStatus = 'not_started' | 'in_progress' | 'done';
type Child = { stateType: 'waiting' | 'active' | 'done'; isRemoved: boolean };
type Scheduled = { isRemoved: boolean; sprintId: string | null };
type Sprint = {
  iterationId: string;
  name: string;
  kind: 'development' | 'ip';
  isCurrent: boolean;
};

export function deriveFeatureStatus(items: readonly Child[]): FeatureStatus {
  const states = new Set(
    items.filter((i) => !i.isRemoved).map((i) => i.stateType),
  );
  if (states.has('active') || states.size > 1) return 'in_progress';
  return states.has('done') ? 'done' : 'not_started';
}

export function computeFeatureProgress(
  items: readonly (Child & Scheduled & { sizeSp: number | null })[],
  piSprints: readonly Sprint[],
) {
  const sprintTiles = piSprints.map(
    ({ iterationId, name, kind, isCurrent }) => ({
      iterationId,
      name,
      kind,
      isCurrent,
      sp: 0,
      storyCount: 0,
    }),
  );
  const tiles = new Map(sprintTiles.map((t) => [t.iterationId, t]));
  let totalStories = 0,
    doneStories = 0,
    inProgressStories = 0,
    doneSp = 0,
    inProgressSp = 0,
    notStartedSp = 0;
  for (const item of items) {
    if (item.isRemoved) continue;
    const sp = item.sizeSp ?? 0;
    totalStories++;
    if (item.stateType === 'done') {
      doneStories++;
      doneSp += sp;
    } else if (item.stateType === 'active') {
      inProgressStories++;
      inProgressSp += sp;
    } else notStartedSp += sp;
    const tile = item.sprintId === null ? undefined : tiles.get(item.sprintId);
    if (tile) {
      tile.storyCount++;
      tile.sp += sp;
    }
  }
  return {
    totalSp: doneSp + inProgressSp + notStartedSp,
    doneSp,
    inProgressSp,
    notStartedSp,
    totalStories,
    doneStories,
    inProgressStories,
    sprintTiles,
  };
}

export function deriveFeatureSprintSpan(
  items: readonly Scheduled[],
  piSprints: readonly Pick<Sprint, 'iterationId'>[],
) {
  const scheduled = new Set(
    items.filter((i) => !i.isRemoved).map((i) => i.sprintId),
  );
  let startSprintIndex = -1,
    endSprintIndex = -1;
  piSprints.forEach(({ iterationId }, index) => {
    if (!scheduled.has(iterationId)) return;
    if (startSprintIndex === -1) startSprintIndex = index;
    endSprintIndex = index;
  });
  return startSprintIndex === -1 ? null : { startSprintIndex, endSprintIndex };
}
