import type { BacklogPlacement } from './schemas';

const INT4_MAX = 2_147_483_647;
export const BACKLOG_RANK_STEP = 1024;
export const BACKLOG_RANK_MAX_SAFE = INT4_MAX - BACKLOG_RANK_STEP;

type RankResult = { rank: number } | { needsRebalance: true };

export function computeNextBottomRank(maxRank: number | null): RankResult {
  if (maxRank !== null && maxRank > BACKLOG_RANK_MAX_SAFE)
    return { needsRebalance: true };
  return { rank: (maxRank ?? 0) + BACKLOG_RANK_STEP };
}

export function computeMidpointRank(
  prevRank: number | null,
  nextRank: number | null,
): RankResult {
  if (nextRank === null) return computeNextBottomRank(prevRank);
  const lower = prevRank ?? 0;
  if (nextRank > INT4_MAX || nextRank - lower <= 1)
    return { needsRebalance: true };
  return { rank: lower + Math.floor((nextRank - lower) / 2) };
}

export function computeRebalancedRanks(orderedIds: readonly string[]) {
  if (orderedIds.length > Math.floor(INT4_MAX / BACKLOG_RANK_STEP))
    throw new RangeError('Too many items for gap-spaced Team backlog ranks.');
  return orderedIds.map((id, index) => ({
    id,
    rank: (index + 1) * BACKLOG_RANK_STEP,
  }));
}

export function computeAnchoredRank(
  teamItems: readonly { id: string; backlogRank: number }[],
  movingItemId: string,
  placement: BacklogPlacement,
): RankResult | null {
  if (placement.mode === 'end') {
    const maxRank = teamItems.reduce(
      (max, item) => Math.max(max, item.backlogRank),
      0,
    );
    return computeNextBottomRank(maxRank);
  }

  // Use the full Team order so items hidden by filters or other sections keep their relative order.
  const ordered = teamItems
    .filter(({ id }) => id !== movingItemId)
    .sort((a, b) => a.backlogRank - b.backlogRank);
  const anchorIndex = ordered.findIndex(
    ({ id }) => id === placement.anchorItemId,
  );
  if (anchorIndex === -1) return null;

  const insertIndex =
    placement.mode === 'before' ? anchorIndex : anchorIndex + 1;
  return computeMidpointRank(
    ordered[insertIndex - 1]?.backlogRank ?? null,
    ordered[insertIndex]?.backlogRank ?? null,
  );
}
