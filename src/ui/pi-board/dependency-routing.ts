type Point = { x: number; y: number };
type Rect = Point & { width: number; height: number };
type Anchor = Point & { nx: number; ny: number };
type Line = {
  id: string;
  fromNodeId: string;
  fromNodeType?: 'work_item' | 'cross_team_mirror' | 'external_dependency';
} & (
  | { toNodeType: 'work_item' | 'external_dependency'; toNodeId: string }
  | { toWorkItemId: string }
);

export function getCardAnchors({ x, y, width, height }: Rect): Anchor[] {
  const anchors: Anchor[] = [];
  for (const fraction of [0.25, 0.5, 0.75]) {
    const at = x + width * fraction;
    anchors.push(
      { x: at, y, nx: 0, ny: -1 },
      { x: at, y: y + height, nx: 0, ny: 1 },
    );
  }
  anchors.push(
    { x, y: y + height / 2, nx: -1, ny: 0 },
    { x: x + width, y: y + height / 2, nx: 1, ny: 0 },
  );
  return anchors;
}
function distance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
export function findNearestAnchor(point: Point, targetRect: Rect) {
  return getCardAnchors(targetRect).reduce((best, a) =>
    distance(point, a) < distance(point, best) ? a : best,
  );
}

function connector(a: Anchor, b: Anchor) {
  const k = Math.max(28, distance(a, b) / 3);
  const ex = b.x + b.nx * 8,
    ey = b.y + b.ny * 8;
  const bx = b.x + b.nx * 9,
    by = b.y + b.ny * 9,
    px = -b.ny * 5,
    py = b.nx * 5;
  return {
    d: `M${a.x} ${a.y} C${a.x + a.nx * k} ${a.y + a.ny * k} ${ex + b.nx * k} ${ey + b.ny * k} ${ex} ${ey}`,
    head: `M${b.x} ${b.y} L${bx + px} ${by + py} L${bx - px} ${by - py} Z`,
  };
}

export function routeDependencyConnectors<T extends Line>(
  nodesById: ReadonlyMap<string, Rect>,
  lines: readonly T[],
) {
  const anchors = new Map<string, Anchor[]>();
  for (const [id, rect] of nodesById) anchors.set(id, getCardAnchors(rect));
  const used = new Set<Anchor>();
  const routes: (T & { d: string; head: string })[] = [];
  for (const line of lines) {
    const source = anchors.get(line.fromNodeId),
      target = anchors.get(
        'toNodeId' in line ? line.toNodeId : line.toWorkItemId,
      );
    if (!source || !target) continue;
    let bestScore = Infinity;
    let best: [Anchor, Anchor] | undefined;
    for (const a of source) {
      for (const b of target) {
        const dx = b.x - a.x,
          dy = b.y - a.y;
        let score = distance(a, b);
        if (a.nx * dx + a.ny * dy <= 0) score += 1000;
        if (b.nx * dx + b.ny * dy >= 0) score += 1000;
        if (used.has(a)) score += 40;
        if (used.has(b)) score += 40;
        if (score < bestScore) {
          bestScore = score;
          best = [a, b];
        }
      }
    }
    if (best) {
      used.add(best[0]);
      used.add(best[1]);
      routes.push({ ...line, ...connector(...best) });
    }
  }
  return routes;
}
