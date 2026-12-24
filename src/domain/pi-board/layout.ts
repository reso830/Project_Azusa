import {
  BLOCKED_EXTRA_HEIGHT,
  CARD_HEIGHT,
  CARD_WIDTH,
  SPRINT_COL_WIDTH,
  classifyBoardGeometryX,
  toBoardX,
} from './fence';

type Position = { xPx: number; yPx: number };
type HorizontalPlacement = { visualLaneKey: string; xPx: number };
type LaneCard = {
  id: string;
  sprintIndex: number;
  isBlocked?: boolean;
  isStretch?: boolean;
  placement?: Position | null;
};
type PlacedCard = Omit<LaneCard, 'placement'> & Position;
const padding = 16;
const height = (card: { isBlocked?: boolean }) =>
  CARD_HEIGHT + (card.isBlocked ? BLOCKED_EXTRA_HEIGHT : 0);
export function computeLaneMinHeightPx(
  cards: readonly { yPx: number; isBlocked?: boolean }[],
  defaultMinHeightPx = 120,
) {
  return cards.reduce(
    (min, card) => Math.max(min, card.yPx + height(card) + padding),
    defaultMinHeightPx,
  );
}
export function computeEffectiveLaneHeightPx(
  savedHeightPx: number | null | undefined,
  minHeightPx: number,
) {
  return Math.max(savedHeightPx ?? 0, minHeightPx);
}
export function clampLaneRelativeY(
  yPx: number,
  cardHeight: number,
  laneHeight: number,
) {
  return Math.max(0, Math.min(yPx, laneHeight - cardHeight));
}

export function isWorkItemPlacementValid(
  placement: HorizontalPlacement,
  item: {
    projectId: string;
    sprintIndex: number;
    commitmentType: 'committed' | 'stretch';
  },
  sprints: readonly { isEnded: boolean }[],
) {
  const { sprintIndex } = item;
  if (placement.visualLaneKey !== item.projectId) return false;
  const x = toBoardX(sprintIndex, placement.xPx);
  const geometry = classifyBoardGeometryX(x, sprints.length, 'work_item');
  return (
    geometry?.sprintIndex === sprintIndex &&
    geometry.isStretch ===
      (item.commitmentType === 'stretch' && sprintIndex < sprints.length - 1)
  );
}

// Reserve every saved rectangle before filling gaps in the caller's stable order.
export function autoPlaceCardsInLane(
  cards: readonly LaneCard[],
  sprintCount: number,
): PlacedCard[] {
  const occupied: PlacedCard[] = [];
  for (const { placement, ...card } of cards)
    if (placement) occupied.push({ ...card, ...placement });
  return cards.map(({ placement, ...card }) => {
    if (placement) return { ...card, ...placement };
    const slots =
      card.isStretch && card.sprintIndex < sprintCount - 1
        ? [SPRINT_COL_WIDTH - CARD_WIDTH / 2]
        : [18, 276];
    let yPx = padding;
    while (true) {
      let nextY = Infinity;
      for (const xPx of slots) {
        const x = toBoardX(card.sprintIndex, xPx);
        let bottom = yPx;
        for (const other of occupied) {
          if (
            other.yPx >= yPx + height(card) ||
            other.yPx + height(other) <= yPx
          )
            continue;
          if (Math.abs(toBoardX(other.sprintIndex, other.xPx) - x) < CARD_WIDTH)
            bottom = Math.max(bottom, other.yPx + height(other));
        }
        if (bottom === yPx) {
          const placed = { ...card, xPx, yPx };
          occupied.push(placed);
          return placed;
        }
        nextY = Math.min(nextY, bottom + 22);
      }
      yPx = nextY;
    }
  });
}
