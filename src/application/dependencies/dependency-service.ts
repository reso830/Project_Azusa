import { and, eq, inArray, ne, or, sql } from 'drizzle-orm';
import type { PgliteDatabase as Db } from 'drizzle-orm/pglite';
import {
  workItems as w,
  boardPlacements,
  features,
  workItemDependencies as edges,
  externalDependencies as ext,
  workItemExternalDependencies as links,
} from '@/persistence/schema';
import {
  normalizeDirectedDependency,
  validateInternalDependency,
  CreateInternalDependencySchema,
  UpdateInternalDependencySchema,
  DeleteInternalDependencySchema,
  DependencyCandidatesQuerySchema,
  evaluateInternalDependencyTiming,
} from '@/domain/dependencies';
import {
  ConflictError,
  PreviewConflict,
  ValidationError,
  requireRecord,
  validate,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import {
  recordHistory,
  workItemWrite,
  type WorkItemOptions,
} from '../work-items/work-item-store';
import { readEndpoints, describeEdge } from './dependency-read-service';
import { isWorkItemInTeamPi } from '@/domain/pi-brief';
import {
  listRisksLinkedToTargetInTx,
  reconcileIrrelevantDependencyRiskLinksInTx,
  reconcileRiskLinksForTargetsInTx,
} from '../pi-brief/brief-guards';
import { reconcileUndatedExternalLandingSprintsInTx } from './external-placement-reconcile';

type Edge = typeof edges.$inferSelect;
type Item = Awaited<ReturnType<typeof readEndpoints>>[number];
const lockGraph = (tx: Tx) =>
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))`,
  );
const touching = (id: string) =>
  or(eq(edges.fromWorkItemId, id), eq(edges.toWorkItemId, id));

async function history(
  tx: Tx,
  actor: string,
  e: Edge,
  from: Item,
  to: Item,
  event: 'dependency_added' | 'dependency_updated' | 'dependency_removed',
  deletedId?: string,
  skipIds: readonly string[] = [],
) {
  for (const item of [from, to]) {
    if (item.id === deletedId || skipIds.includes(item.id)) continue;
    const other = item === from ? to : from;
    const action =
      event === 'dependency_added'
        ? 'Added'
        : event === 'dependency_updated'
          ? 'Updated'
          : 'Removed';
    await recordHistory(
      tx,
      item.id,
      actor,
      event,
      action + ' dependency with ' + other.workItemKey,
      {
        dependencyId: e.id,
        role: item === from ? 'predecessor' : 'successor',
        counterpartId: other.id,
        counterpartKey: other.workItemKey,
        counterpartTitle: other.title,
        name: e.name,
        note: e.note,
        ...(event === 'dependency_removed'
          ? { reason: deletedId ? 'work_item_deleted' : 'removed' }
          : {}),
      },
    );
  }
}
function result(edge: Edge, from: Item, to: Item) {
  const { displayName, scope, timingStatus } = describeEdge(edge, from, to);
  return { dependency: { ...edge, displayName, scope, timingStatus } };
}
async function endpoints(
  tx: Tx,
  pair: Pick<Edge, 'fromWorkItemId' | 'toWorkItemId'>,
) {
  const scope = inArray(w.id, [pair.fromWorkItemId, pair.toWorkItemId]);
  await tx
    .select({ id: w.id })
    .from(w)
    .where(scope)
    .orderBy(w.id)
    .for('update');
  const items = await readEndpoints(tx, scope);
  return {
    from: requireRecord(
      items.filter((i) => i.id === pair.fromWorkItemId),
      'Predecessor',
    ),
    to: requireRecord(
      items.filter((i) => i.id === pair.toWorkItemId),
      'Successor',
    ),
  };
}
async function insertEdge(
  tx: Tx,
  actor: string,
  data: Pick<
    typeof edges.$inferInsert,
    'fromWorkItemId' | 'toWorkItemId' | 'name' | 'note'
  >,
  from: Item,
  to: Item,
) {
  const [edge] = await tx
    .insert(edges)
    .values({ ...data, createdBy: actor, updatedBy: actor })
    .returning();
  await history(tx, actor, edge!, from, to, 'dependency_added');
  return result(edge!, from, to);
}
export async function createInternalDependency(
  db: Db,
  input: unknown,
  _options?: WorkItemOptions,
) {
  void _options; // Internal timing depends only on Sprint bounds, independent of today.
  const { briefContext, ...data } = validate(
    CreateInternalDependencySchema,
    input,
  );
  return workItemWrite(db, async (tx, actor) => {
    await lockGraph(tx);
    const { from, to } = await endpoints(tx, data);
    if (
      briefContext &&
      ![from, to].some((i) =>
        isWorkItemInTeamPi(i, briefContext.teamId, briefContext.piId),
      )
    )
      throw new ValidationError(
        'Select a work item in the selected Team and PI.',
      );
    await assertValidPair(tx, from, to);
    return insertEdge(tx, actor, data, from, to);
  });
}

function graphEdges(tx: Tx, excludeId?: string) {
  return tx
    .select({
      fromWorkItemId: edges.fromWorkItemId,
      toWorkItemId: edges.toWorkItemId,
    })
    .from(edges)
    .where(excludeId ? ne(edges.id, excludeId) : undefined);
}

async function assertValidPair(
  tx: Tx,
  from: Item,
  to: Item,
  excludeId?: string,
) {
  if (from.isRemoved || to.isRemoved)
    throw new ConflictError('Cannot link a Removed work item.');
  const error = validateInternalDependency(await graphEdges(tx, excludeId), {
    fromWorkItemId: from.id,
    toWorkItemId: to.id,
  });
  if (error?.code === 'self')
    throw new ValidationError('A work item cannot depend on itself.');
  if (error?.code === 'duplicate')
    throw new ConflictError('This dependency already exists.');
  if (error?.code === 'cycle') {
    const keys = new Map(
      (
        await tx
          .select({ id: w.id, key: w.workItemKey })
          .from(w)
          .where(inArray(w.id, error.path))
      ).map((r) => [r.id, r.key]),
    );
    const path = error.path.map((id) => keys.get(id));
    throw new ConflictError(
      'This would create a circular dependency (' + path.join(' → ') + ').',
      [{ code: 'CYCLE_DETECTED', path }],
    );
  }
}

async function lockedDependency(
  tx: Tx,
  id: string,
  expected: {
    expectedFromWorkItemId: string;
    expectedToWorkItemId: string;
    expectedLinkedRiskIds?: string[];
  },
) {
  await lockGraph(tx);
  const edge = requireRecord(
    await tx.select().from(edges).where(eq(edges.id, id)).for('update'),
    'Dependency',
  );
  const currentLinkedRisks = expected.expectedLinkedRiskIds
    ? await listRisksLinkedToTargetInTx(tx, 'internal_dependency', id)
    : undefined;
  const riskIds = new Set(expected.expectedLinkedRiskIds);
  if (
    edge.fromWorkItemId !== expected.expectedFromWorkItemId ||
    edge.toWorkItemId !== expected.expectedToWorkItemId ||
    (currentLinkedRisks &&
      (riskIds.size !== currentLinkedRisks.length ||
        currentLinkedRisks.some((r) => !riskIds.has(r.id))))
  )
    throw new PreviewConflict('Dependency changed. Refresh and try again.', {
      currentFromWorkItemId: edge.fromWorkItemId,
      currentToWorkItemId: edge.toWorkItemId,
      currentLinkedRisks,
    });
  return edge;
}
async function invalidateMirrors(tx: Tx, ids: string[]) {
  await tx
    .delete(boardPlacements)
    .where(
      and(
        eq(boardPlacements.subjectType, 'cross_team_mirror'),
        inArray(boardPlacements.subjectId, ids),
      ),
    );
}

export async function updateInternalDependency(
  db: Db,
  id: string,
  input: unknown,
) {
  const data = validate(UpdateInternalDependencySchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const previous = await lockedDependency(tx, id, data);
    const fromWorkItemId = data.fromWorkItemId ?? previous.fromWorkItemId;
    const toWorkItemId = data.toWorkItemId ?? previous.toWorkItemId;
    const { from, to } = await endpoints(tx, { fromWorkItemId, toWorkItemId });
    await assertValidPair(tx, from, to, id);
    const edge = requireRecord(
      await tx
        .update(edges)
        .set({
          fromWorkItemId,
          toWorkItemId,
          name: data.name,
          note: data.note,
          updatedBy: actor,
        })
        .where(eq(edges.id, id))
        .returning(),
      'Dependency',
    );
    if (
      previous.fromWorkItemId !== from.id ||
      previous.toWorkItemId !== to.id
    ) {
      const old = await endpoints(tx, previous);
      await history(
        tx,
        actor,
        previous,
        old.from,
        old.to,
        'dependency_removed',
        undefined,
        [from.id, to.id],
      );
      await reconcileIrrelevantDependencyRiskLinksInTx(
        tx,
        [id],
        [],
        actor,
        'Dependency endpoints changed.',
      );
      await invalidateMirrors(tx, [previous.fromWorkItemId, from.id]);
    }
    await history(tx, actor, edge, from, to, 'dependency_updated');
    return result(edge, from, to);
  });
}
export async function deleteInternalDependency(
  db: Db,
  id: string,
  input: unknown,
) {
  const data = validate(DeleteInternalDependencySchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const edge = await lockedDependency(tx, id, data);
    const { from, to } = await endpoints(tx, edge);
    await reconcileRiskLinksForTargetsInTx(
      tx,
      'internal_dependency',
      [id],
      actor,
      'Dependency deleted.',
    );
    await history(tx, actor, edge, from, to, 'dependency_removed');
    await tx.delete(edges).where(eq(edges.id, id));
    await invalidateMirrors(tx, [from.id]);
    return { deletedId: id };
  });
}

export async function searchDependencyCandidates(
  db: Db,
  input: unknown,
  _options?: WorkItemOptions,
) {
  void _options; // Internal timing depends only on Sprint bounds, independent of today.
  const {
    workItemId,
    direction: legacy,
    role,
    excludeDependencyId,
    teamId,
    piId,
    q,
    limit,
  } = validate(DependencyCandidatesQuerySchema, input);
  return db.transaction(
    async (tx) => {
      const direction = role
        ? role === 'predecessor'
          ? 'needs'
          : 'needed_by'
        : legacy;
      const current = workItemId
        ? requireRecord(
            await readEndpoints(tx, eq(w.id, workItemId)),
            'Work item',
          )
        : null;
      const graph =
        current && direction ? await graphEdges(tx, excludeDependencyId) : [];
      const preferred = and(
        teamId ? eq(w.teamId, teamId) : undefined,
        piId ? sql`coalesce(${w.piId},${features.piId})=${piId}` : undefined,
      );
      const matches = await readEndpoints(
        tx,
        and(
          current ? ne(w.id, current.id) : undefined,
          eq(w.isRemoved, false),
          q
            ? sql`(strpos(lower(${w.title}),lower(${q}))>0 or lower(${w.workItemKey})=lower(${q}))`
            : undefined,
        )!,
        limit,
        preferred ? sql`case when ${preferred} then 0 else 1 end` : undefined,
      );
      return {
        candidates: matches.map((item) => {
          const error =
            current && direction
              ? validateInternalDependency(
                  graph,
                  normalizeDirectedDependency(current.id, item.id, direction),
                )
              : undefined;
          const [p, s] =
            direction === 'needs' ? [item, current] : [current, item];
          const timingPreview =
            p && s && direction ? evaluateInternalDependencyTiming(p, s) : null;
          const {
            id,
            workItemKey,
            itemType,
            title,
            trainId,
            trainName,
            teamId,
            teamName,
            sprintId,
            sprintName,
            stateName,
          } = item;
          return {
            id,
            featureId: item.featureId,
            featureKey: item.featureKey,
            featureName: item.featureName,
            featureColorToken: item.featureColorToken,
            piId: item.piId ?? item.featurePiId,
            workItemKey,
            itemType,
            title,
            trainId,
            trainName,
            teamId,
            teamName,
            sprintId,
            sprintName,
            stateName,
            alreadyLinked: error?.code === 'duplicate',
            wouldCreateCycle: error?.code === 'cycle',
            timingPreview,
            timingAdvisory:
              timingPreview === 'late' && p && s
                ? s.workItemKey +
                  ' (' +
                  s.sprintName +
                  ') depends on ' +
                  p.workItemKey +
                  ', which is delivered in a later Sprint (' +
                  p.sprintName +
                  ').'
                : null,
          };
        }),
      };
    },
    { accessMode: 'read only' },
  );
}

// Deleting an item writes history on its counterparts: lock them before externals.
export async function lockCounterparts(tx: Tx, id: string) {
  const pairs = await tx.select().from(edges).where(touching(id));
  if (!pairs.length) return;
  await tx
    .select({ id: w.id })
    .from(w)
    .where(
      inArray(
        w.id,
        pairs.flatMap((e) => [e.fromWorkItemId, e.toWorkItemId]),
      ),
    )
    .orderBy(w.id)
    .for('update');
}
export async function lockedExternals(tx: Tx, id: string) {
  return tx
    .select()
    .from(ext)
    .where(
      inArray(
        ext.id,
        tx
          .select({ id: links.externalDependencyId })
          .from(links)
          .where(eq(links.workItemId, id)),
      ),
    )
    .orderBy(ext.id)
    .for('update');
}
export async function bumpExternal(tx: Tx, id: string, actor: string) {
  return requireRecord(
    await tx
      .update(ext)
      .set({ mutationVersion: sql`${ext.mutationVersion}+1`, updatedBy: actor })
      .where(eq(ext.id, id))
      .returning(),
    'External dependency',
  );
}
export async function prepareDependencyDeletion(
  tx: Tx,
  id: string,
  actor: string,
) {
  for (const edge of await tx.select().from(edges).where(touching(id))) {
    const { from, to } = await endpoints(tx, edge);
    await history(tx, actor, edge, from, to, 'dependency_removed', id);
  }
  for (const e of await lockedExternals(tx, id))
    await bumpExternal(tx, e.id, actor);
}
export async function copyWorkItemDependenciesInTx(
  tx: Tx,
  sourceId: string,
  copyId: string,
  copyTrainId: string,
  actor: string,
) {
  await lockGraph(tx);
  const graph = await tx.select().from(edges);
  for (const edge of graph.filter(
    (e) => e.fromWorkItemId === sourceId || e.toWorkItemId === sourceId,
  )) {
    const pair = {
      fromWorkItemId:
        edge.fromWorkItemId === sourceId ? copyId : edge.fromWorkItemId,
      toWorkItemId: edge.toWorkItemId === sourceId ? copyId : edge.toWorkItemId,
    };
    const { from, to } = await endpoints(tx, pair);
    if (from.isRemoved || to.isRemoved) continue;
    if (validateInternalDependency(graph, pair))
      throw new ConflictError('Cannot copy an invalid dependency.');
    const { dependency } = await insertEdge(
      tx,
      actor,
      { ...pair, name: edge.name, note: edge.note },
      from,
      to,
    );
    graph.push(dependency);
  }
  for (const e of await lockedExternals(tx, sourceId)) {
    if (e.trainId !== copyTrainId) continue;
    await tx.insert(links).values({
      externalDependencyId: e.id,
      workItemId: copyId,
      createdBy: actor,
    });
    await bumpExternal(tx, e.id, actor);
    await reconcileUndatedExternalLandingSprintsInTx(tx, [e.id], actor);
    await recordHistory(
      tx,
      copyId,
      actor,
      'external_dependency_linked',
      'Linked ' + e.title,
      { externalDependencyId: e.id, title: e.title, provider: e.provider },
    );
  }
}
