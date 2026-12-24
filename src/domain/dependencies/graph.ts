type Edge = { fromWorkItemId: string; toWorkItemId: string };
type IdentifiedEdge = Edge & { id: string };

export function normalizeDirectedDependency(
  currentId: string,
  targetId: string,
  direction: 'needs' | 'needed_by',
): Edge {
  return direction === 'needs'
    ? { fromWorkItemId: targetId, toWorkItemId: currentId }
    : { fromWorkItemId: currentId, toWorkItemId: targetId };
}

function adjacency<T extends Edge>(edges: readonly T[], reverse = false) {
  const map = new Map<string, T[]>();
  for (const edge of edges) {
    const key = reverse ? edge.toWorkItemId : edge.fromWorkItemId;
    const list = map.get(key);
    if (list) list.push(edge);
    else map.set(key, [edge]);
  }
  return map;
}

// The caller supplies every persisted edge, even those hidden by removal.
export function detectDependencyCycle(
  edges: readonly Edge[],
  candidate: Edge,
): string[] | null {
  const { toWorkItemId: start, fromWorkItemId: end } = candidate;
  const next = adjacency(edges);
  const parent = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  for (const id of queue) {
    if (id === end) {
      const path = [start];
      for (
        let current: string | null = id;
        current !== null;
        current = parent.get(current)!
      )
        path.push(current);
      return path.reverse();
    }
    for (const { toWorkItemId: child } of next.get(id) ?? []) {
      if (parent.has(child)) continue;
      parent.set(child, id);
      queue.push(child);
    }
  }
  return null;
}

export function validateInternalDependency(
  edges: readonly Edge[],
  candidate: Edge,
) {
  const { fromWorkItemId: from, toWorkItemId: to } = candidate;
  if (from === to) return { code: 'self' } as const;
  if (edges.some((e) => e.fromWorkItemId === from && e.toWorkItemId === to))
    return { code: 'duplicate' } as const;
  const path = detectDependencyCycle(edges, candidate);
  return path ? ({ code: 'cycle', path } as const) : null;
}

export function getTransitiveChain(
  selectedNodeId: string,
  edges: readonly IdentifiedEdge[],
) {
  const nodeIds = new Set([selectedNodeId]),
    edgeIds = new Set<string>();
  for (const reverse of [true, false]) {
    const next = adjacency(edges, reverse);
    // Separate frontiers keep a sibling of the selected card out of its chain.
    const frontier = new Set([selectedNodeId]);
    for (const node of frontier) {
      nodeIds.add(node);
      for (const edge of next.get(node) ?? []) {
        edgeIds.add(edge.id);
        frontier.add(reverse ? edge.fromWorkItemId : edge.toWorkItemId);
      }
    }
  }
  return { nodeIds, edgeIds };
}

type FlowNode = {
  id: string;
  workItemKey: string;
  sprint: { scheduledStartDate: string } | null;
};
export function computeDeliveryFlowOrder(
  activeNodes: readonly FlowNode[],
  activeEdges: readonly Edge[],
) {
  const nodes = new Map(activeNodes.map((n) => [n.id, n]));
  const incoming = new Map(activeNodes.map((n) => [n.id, 0]));
  const edges = activeEdges.filter(
    (e) => nodes.has(e.fromWorkItemId) && nodes.has(e.toWorkItemId),
  );
  const next = adjacency(edges);
  for (const { toWorkItemId: id } of edges)
    incoming.set(id, incoming.get(id)! + 1);
  let ready = activeNodes.filter((n) => incoming.get(n.id) === 0);
  const waves: string[][] = [];
  let count = 0;
  while (ready.length) {
    ready.sort(
      (a, b) =>
        (a.sprint?.scheduledStartDate ?? '9999-99-99').localeCompare(
          b.sprint?.scheduledStartDate ?? '9999-99-99',
          'en',
        ) || Number(a.workItemKey.slice(3)) - Number(b.workItemKey.slice(3)),
    );
    waves.push(ready.map((n) => n.id));
    count += ready.length;
    const following: FlowNode[] = [];
    for (const node of ready) {
      for (const { toWorkItemId: id } of next.get(node.id) ?? []) {
        const remaining = incoming.get(id)! - 1;
        incoming.set(id, remaining);
        if (!remaining) following.push(nodes.get(id)!);
      }
    }
    ready = following;
  }
  if (count !== nodes.size) throw new Error('Delivery flow contains a cycle.');
  return waves;
}
