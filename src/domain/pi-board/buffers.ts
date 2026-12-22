export const TEAM_BUFFERS_LANE = '__team_buffers__';
const titles = new Map([
  ['SW maintenance', 'Bugfix'],
  ['SW maintenance (bugs)', 'Bugfix'],
  ['Feature development', 'Feature'],
  ['Enablers', 'Enabler'],
  ['Technical debt', 'Tech debt'],
  ['Estimations', 'Estimation'],
]);
export function defaultBufferTitleForCategory({
  name,
  semanticRole,
}: {
  name: string;
  semanticRole?: string | null;
}) {
  if (semanticRole === 'maintenance_bugs') return 'Bugfix buffer';
  if (semanticRole === 'feature') return 'Feature buffer';
  return (titles.get(name) ?? name) + ' buffer';
}
export function computePlannedSpBreakdown(
  items: readonly {
    sizeSp: number | null;
    commitmentType: 'committed' | 'stretch';
    isRemoved?: boolean;
  }[],
  buffers: readonly { sizeSp: number; status: 'reserved' | 'released' }[],
) {
  const bufferSp = buffers.reduce(
    (sum, b) => sum + (b.status === 'reserved' ? b.sizeSp : 0),
    0,
  );
  let committedBaseSp = bufferSp,
    stretchSp = 0;
  for (const item of items) {
    if (item.isRemoved) continue;
    if (item.commitmentType === 'stretch') stretchSp += item.sizeSp ?? 0;
    else committedBaseSp += item.sizeSp ?? 0;
  }
  return {
    committedBaseSp,
    bufferSp,
    stretchSp,
    plannedSp: committedBaseSp + stretchSp,
  };
}
