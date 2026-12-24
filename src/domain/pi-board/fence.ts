export const SPRINT_COL_WIDTH = 530;
export const CARD_WIDTH = 232;
export const CARD_HEIGHT = 126;
export const BLOCKED_EXTRA_HEIGHT = 36;
export const STRETCH_OVERLAP_RATIO = 0.25;

export function toBoardX(sprintIndex: number, xPx: number) {
  return sprintIndex * SPRINT_COL_WIDTH + xPx;
}
export function toColumnRelativeX(boardX: number, sprintIndex: number) {
  return boardX - toBoardX(sprintIndex, 0);
}
export function normalizeCommittedColumnX(xPx: number) {
  return Math.max(0, Math.min(SPRINT_COL_WIDTH - CARD_WIDTH, xPx));
}

type Subject = 'work_item' | 'buffer' | 'external_dependency';
type Sprint = { isEnded: boolean };

function measure(x: number, sprintCount: number) {
  if (
    !Number.isInteger(sprintCount) ||
    sprintCount < 1 ||
    !Number.isFinite(x) ||
    x < 0 ||
    x + CARD_WIDTH > sprintCount * SPRINT_COL_WIDTH
  )
    return null;
  const left = Math.floor(x / SPRINT_COL_WIDTH);
  const leftWidth = Math.min(CARD_WIDTH, toBoardX(left + 1, 0) - x);
  const rightWidth = CARD_WIDTH - leftWidth;
  return {
    x,
    left,
    majority: leftWidth >= rightWidth ? left : left + 1,
    acrossFence:
      Math.min(leftWidth, rightWidth) >= CARD_WIDTH * STRETCH_OVERLAP_RATIO,
  };
}

// Submitted and stored positions must already fit on the board.
export function classifyBoardGeometryX(
  boardX: number,
  sprintCount: number,
  subjectType: Subject,
) {
  const m = measure(boardX, sprintCount);
  if (!m) return null;
  const isStretch = subjectType === 'work_item' && m.acrossFence;
  return { sprintIndex: isStretch ? m.left : m.majority, isStretch };
}

function measureDrop(boardX: number, sprintCount: number) {
  if (!Number.isFinite(boardX)) return null;
  const maxX = sprintCount * SPRINT_COL_WIDTH - CARD_WIDTH;
  return measure(Math.max(0, Math.min(Math.round(boardX), maxX)), sprintCount);
}

export function classifyTrackerDrop(boardX: number, sprintCount: number) {
  const m = measureDrop(boardX, sprintCount);
  if (!m) return null;
  return {
    sprintIndex: m.majority,
    isStretch: false,
    xPx: normalizeCommittedColumnX(toColumnRelativeX(m.x, m.majority)),
  };
}

// Classify the exact integer pixel that will be submitted, even at fractional zoom.
export function classifyBoardDrop(
  boardX: number,
  sprints: readonly Sprint[],
  subjectType: Subject,
  sourceSprint?: Sprint | null,
) {
  if (subjectType === 'external_dependency')
    return classifyTrackerDrop(boardX, sprints.length);
  const m = measureDrop(boardX, sprints.length);
  if (!m || sprints[m.majority]?.isEnded) return null;
  const candidate = subjectType === 'work_item' && m.acrossFence;
  const isStretch =
    candidate &&
    !sourceSprint?.isEnded &&
    !sprints[m.left]?.isEnded &&
    !sprints[m.left + 1]?.isEnded;
  const sprintIndex = isStretch ? m.left : m.majority;
  const relative = toColumnRelativeX(m.x, sprintIndex);
  return {
    sprintIndex,
    isStretch,
    xPx:
      candidate && !isStretch ? normalizeCommittedColumnX(relative) : relative,
  };
}
