import { it, expect } from 'vitest';
import {
  getCardAnchors,
  findNearestAnchor,
  routeDependencyConnectors,
} from '@/ui/pi-board/dependency-routing';
const rect = { x: 0, y: 0, width: 100, height: 60 };
it('places paired quarter anchors and side midpoints with outward normals', () => {
  const anchors = getCardAnchors(rect);
  expect(anchors.map((a) => [a.x, a.y, a.nx, a.ny])).toEqual([
    [25, 0, 0, -1],
    [25, 60, 0, 1],
    [50, 0, 0, -1],
    [50, 60, 0, 1],
    [75, 0, 0, -1],
    [75, 60, 0, 1],
    [0, 30, -1, 0],
    [100, 30, 1, 0],
  ]);
  for (const a of anchors)
    expect(findNearestAnchor({ x: a.x + 2, y: a.y - 3 }, rect)).toEqual(a);
});
it('routes along facing normals with the arrow tip on the successor', () => {
  const nodes = new Map([
    ['a', rect],
    ['b', { ...rect, x: 190 }],
  ]);
  const [line] = routeDependencyConnectors(nodes, [
    { id: 'ab', fromNodeId: 'a', toWorkItemId: 'b' },
  ]);
  expect(line?.d).toBe('M100 30 C130 30 152 30 182 30');
  expect(line?.head).toBe('M190 30 L181 25 L181 35 Z');
});
it('puts the arrow on the tracker for outgoing links and the item for incoming links', () => {
  const nodes = new Map([
    ['item', rect],
    ['tracker', { ...rect, x: 190 }],
  ]);
  const outgoing = {
    id: 'out',
    fromNodeType: 'work_item',
    fromNodeId: 'item',
    toNodeType: 'external_dependency',
    toNodeId: 'tracker',
  } as const;
  const incoming = {
    id: 'in',
    fromNodeType: 'external_dependency',
    fromNodeId: 'tracker',
    toNodeType: 'work_item',
    toNodeId: 'item',
  } as const;
  expect(routeDependencyConnectors(nodes, [outgoing])[0]?.head).toMatch(
    /^M190 30 /,
  );
  expect(routeDependencyConnectors(nodes, [incoming])[0]?.head).toMatch(
    /^M100 30 /,
  );
  expect(
    routeDependencyConnectors(nodes, [{ ...outgoing, toNodeId: 'hidden' }]),
  ).toEqual([]);
});
it('spreads shared endpoints and resets usage for each render', () => {
  const nodes = new Map([
    ['a', rect],
    ['b', { ...rect, y: 120 }],
    ['c', { ...rect, y: 240 }],
  ]);
  const lines = ['b', 'c'].map((id) => ({
    id,
    fromNodeId: 'a',
    toWorkItemId: id,
  }));
  const routes = routeDependencyConnectors(nodes, lines);
  expect(routes[0]?.d).toMatch(/^M25 60 C25 88 /);
  expect(routes[1]?.d).toMatch(/^M50 60 /);
  expect(routeDependencyConnectors(nodes, lines)).toEqual(routes);
  expect(
    routeDependencyConnectors(nodes, [
      { ...lines[0]!, toWorkItemId: 'absent' },
    ]),
  ).toEqual([]);
});
