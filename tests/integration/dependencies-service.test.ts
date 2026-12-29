import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { and, eq } from 'drizzle-orm';
import { it, expect, beforeAll, afterAll } from 'vitest';
import { seedMockData } from '../../scripts/db/mock-data';
import {
  features,
  risks,
  riskLinks,
  riskHistoryEvents,
  workItems,
  teams,
  pis,
  iterations,
  boardPlacements,
  boardInstances,
  workItemDependencies,
  externalDependencies,
  workItemHistoryEvents,
} from '@/persistence/schema';
import * as internal from '@/application/dependencies/dependency-service';
import * as ext from '@/application/dependencies/external-dependency-service';
import { getFeaturePage } from '@/application/registry/registry-service';
import {
  getWorkItemDetail,
  updateWorkItem,
} from '@/application/work-items/work-item-service';
import {
  duplicateWorkItem,
  removeWorkItem,
  restoreWorkItem,
  deleteWorkItem,
  undoDuplicateWorkItem,
  moveWorkItemTeam,
} from '@/application/work-items/work-item-lifecycle-service';
import {
  dropBoardWorkItem,
  readTeamPiBoard,
  saveBoardPlacement,
  saveLaneHeight,
} from '@/application/pi-board/pi-board-service';
import { deleteTrain } from '@/application/organization/organization-service';
import { moveBacklogItem } from '@/application/backlog/backlog-service';
import { readTeamPiBriefDependenciesInTx } from '@/application/dependencies/dependency-read-service';
import {
  createPi,
  updatePi,
  createIteration,
  updateIteration,
  deleteIteration,
} from '@/application/organization/cadence-service';
import { EXTERNAL_DEPENDENCIES_LANE as lane } from '@/domain/pi-board';
const client = new PGlite();
const db = drizzle(client);
const clock = { today: '2027-01-03' };
type Item = typeof workItems.$inferSelect;
let source: Item, remote: Item, foreign: Item;
let scope: { teamId: string; piId: string };
const board = (teamId = scope.teamId) =>
  readTeamPiBoard(db, { ...scope, teamId }, clock);
const detail = (id: string) => getWorkItemDetail(db, id, clock);
const preview = (edge: { fromWorkItemId: string; toWorkItemId: string }) => ({
  expectedFromWorkItemId: edge.fromWorkItemId,
  expectedToWorkItemId: edge.toWorkItemId,
});
const confirmEdge = (edge: typeof workItemDependencies.$inferSelect) => ({
  ...preview(edge),
  confirmed: true,
  expectedLinkedRiskIds: [],
});
const copy = (title: string, copyDependencies = false) =>
  duplicateWorkItem(db, source.id, { title, copyDependencies }, clock);
const edge = (fromWorkItemId: string, toWorkItemId: string) =>
  internal.createInternalDependency(db, { fromWorkItemId, toWorkItemId });
const make = (ids: string[], extra: object = {}) =>
  ext
    .createExternalDependency(
      db,
      {
        trainId: source.trainId,
        title: 'Signing keys',
        provider: 'Bank',
        workItemIds: ids,
        ...extra,
      },
      clock,
    )
    .then((r) => r.externalDependency);
beforeAll(async () => {
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  await seedMockData(db, clock.today);
  const items = await db.select().from(workItems);
  source = items.find(
    (i) => i.title === 'Preselect the default saved card at checkout',
  )!;
  remote = items.find((i) => i.title.startsWith('Validate postcodes'))!;
  foreign = items.find((i) => i.title.startsWith('Register a passkey'))!;
  scope = { teamId: source.teamId, piId: source.piId! };
}, 90000);
afterAll(() => client.close());

it('reads visible and off-board dependencies without writing or changing planned SP', async () => {
  const read = await board();
  expect(await db.$count(boardInstances)).toBe(0);
  expect(
    read.crossTeamMirrors.find((c) => c.id === remote.id)?.consumingWorkItems,
  ).toHaveLength(2);
  expect(read.dependencyLines.some((l) => l.style === 'late')).toBe(true);
  expect(
    read.workItems.some((c) => c.planIssueTooltips.length && c.crossTeamBadge),
  ).toBe(true);
  const features = await readTeamPiBoard(
    db,
    { ...scope, view: 'features' },
    clock,
  );
  expect(features.lanes.some((l) => l.isExternalDependenciesLane)).toBe(false);
  expect(features.dependencyLines).toEqual([]);
  const [next] = await db
    .select()
    .from(pis)
    .where(and(eq(pis.trainId, source.trainId), eq(pis.name, 'PI 2')));
  const [later] = await db
    .select()
    .from(iterations)
    .where(eq(iterations.piId, next!.id));
  const laterItem = await copy('Later PI');
  await moveWorkItemTeam(
    db,
    laterItem.id,
    {
      targetTrainId: source.trainId,
      targetTeamId: remote.teamId,
      expectedMutationVersion: 0,
    },
    clock,
  );
  await updateWorkItem(db, laterItem.id, { sprintId: later!.id }, clock);
  const { dependency } = await edge(laterItem.id, source.id);
  const after = await board();
  expect(after.sprints).toEqual(read.sprints);
  expect(after.crossTeamMirrors.some((m) => m.id === laterItem.id)).toBe(false);
  expect(after.planChecks).toContainEqual(
    expect.objectContaining({
      kind: 'cross_team',
      dependencyId: dependency.id,
    }),
  );
  await deleteWorkItem(db, laterItem.id);
});
it('serializes competing edges, retains hidden cycles and records both endpoints', async () => {
  const a = await copy('A'),
    b = await copy('B'),
    c = await copy('C'),
    d = await copy('D');
  expect(a.dependencies).toEqual({
    predecessors: [],
    successors: [],
    external: [],
  });
  await expect(edge(a.id, a.id)).rejects.toMatchObject({ status: 400 });
  const { dependency: ab } = await edge(a.id, b.id);
  expect(ab.displayName).toBe(a.workItemKey + ' A');
  await expect(edge(a.id, b.id)).rejects.toMatchObject({ status: 409 });
  await expect(edge(b.id, a.id)).rejects.toMatchObject({ status: 409 });
  await edge(c.id, d.id);
  const results = await Promise.allSettled([
    edge(b.id, c.id),
    edge(d.id, a.id),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.find((r) => r.status === 'rejected')).toMatchObject({
    reason: { status: 409, message: expect.stringContaining('circular') },
  });
  for (const r of results)
    if (r.status === 'fulfilled')
      await internal.deleteInternalDependency(
        db,
        r.value.dependency.id,
        confirmEdge(r.value.dependency),
      );
  await edge(b.id, c.id);
  await internal.updateInternalDependency(db, ab.id, {
    ...preview(ab),
    name: 'Gate',
    note: 'Review',
  });
  expect((await detail(b.id)).dependencies.predecessors[0]).toMatchObject({
    displayName: 'Gate',
    note: 'Review',
  });
  const feature = async () =>
    (
      await getFeaturePage(db, source.featureId!, clock)
    ).dependencies.internal.map((i) => i.dependencyId);
  expect(await feature()).toContain(ab.id);
  await removeWorkItem(
    db,
    b.id,
    { reason: 'Superseded by another item' },
    clock,
  );
  expect(
    (await detail(a.id)).dependencies.successors[0]?.workItem.isRemoved,
  ).toBe(true);
  expect(await feature()).not.toContain(ab.id);
  await expect(edge(c.id, a.id)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining(b.workItemKey),
  });
  await restoreWorkItem(db, b.id, {}, clock);
  expect(await feature()).toContain(ab.id);
  await internal.deleteInternalDependency(db, ab.id, confirmEdge(ab));
  expect((await detail(a.id)).dependencies.successors).toEqual([]);
  expect((await detail(b.id)).dependencies.predecessors).toEqual([]);
  for (const id of [a.id, b.id])
    expect(
      (
        await db
          .select()
          .from(workItemHistoryEvents)
          .where(eq(workItemHistoryEvents.workItemId, id))
      ).map((h) => h.eventType),
    ).toEqual(
      expect.arrayContaining([
        'dependency_added',
        'dependency_updated',
        'dependency_removed',
      ]),
    );
});
it('copies directions and shared links, bumps versions before both kinds of hard delete', async () => {
  const external = await make([source.id], {
    landingSprintId: source.sprintId,
  });
  for (const remove of [undoDuplicateWorkItem, deleteWorkItem]) {
    const duplicate = await copy('Linked copy', true);
    const original = await detail(source.id);
    for (const direction of ['predecessors', 'successors'] as const) {
      const keys = (d: typeof duplicate) =>
        d.dependencies[direction].map((row) => row.workItem.id).sort();
      expect(keys(duplicate)).toEqual(keys(original));
    }
    const linked = duplicate.dependencies.external.find(
      (e) => e.externalDependencyId === external.id,
    )!;
    expect(linked.mutationVersion).toBeGreaterThan(external.mutationVersion);
    await remove(db, duplicate.id);
    const expectedMutationVersion = linked.mutationVersion;
    await expect(
      ext.updateExternalDependency(db, external.id, {
        expectedMutationVersion,
        status: 'arrived',
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      ext.moveExternalDependencySprint(db, external.id, {
        ...scope,
        expectedMutationVersion,
        targetIterationId: source.sprintId,
        xPx: 1,
        yPx: 1,
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      (await detail(source.id)).dependencies.external.find(
        (e) => e.externalDependencyId === external.id,
      )?.mutationVersion,
    ).toBe(expectedMutationVersion + 1);
    const events = await db
      .select()
      .from(workItemHistoryEvents)
      .where(eq(workItemHistoryEvents.eventType, 'dependency_removed'));
    expect(
      events.some(
        (h) =>
          h.payloadJson.counterpartId === duplicate.id &&
          h.payloadJson.reason === 'work_item_deleted',
      ),
    ).toBe(true);
  }
});
it('separates calendar from landing, derives per-child timing and confirms the exact impacted set', async () => {
  const a = await copy('First child'),
    b = await copy('Last child');
  const before = await board();
  const [first, middle, last] = before.sprints;
  const e = await make([a.id], {
    piId: scope.piId,
    expectedDate: middle!.scheduledStartDate,
  });
  expect(e.landingSprintId).toBe(middle!.iterationId);
  const outside = await make([], {
    piId: scope.piId,
    expectedDate: '2030-01-02',
  });
  expect(outside.landingSprintId).toBeNull();
  expect(
    (await board()).externalTrackers.some((t) => t.id === outside.id),
  ).toBe(false);
  const { externalDependency: edited } = await ext.updateExternalDependency(
    db,
    e.id,
    { expectedMutationVersion: 1, expectedDate: '2030-01-02' },
  );
  expect(edited.landingSprintId).toBeNull();
  const { externalDependency: reset } = await ext.updateExternalDependency(
    db,
    e.id,
    {
      expectedMutationVersion: edited.mutationVersion,
      expectedDate: middle!.scheduledStartDate,
    },
  );
  expect(reset.landingSprintId).toBe(e.landingSprintId);
  const { externalDependency: shared } = await ext.linkExternalDependency(
    db,
    e.id,
    { workItemId: b.id },
  );
  const confirm = {
    expectedLinkedRiskIds: [],
    expectedMutationVersion: edited.mutationVersion,
    confirmed: true,
    expectedLinkedWorkItemIds: [a.id],
  };
  for (const expectedMutationVersion of [
    edited.mutationVersion,
    shared.mutationVersion,
  ])
    await expect(
      ext.deleteExternalDependency(db, e.id, {
        ...confirm,
        expectedMutationVersion,
      }),
    ).rejects.toMatchObject({
      status: 409,
      current: {
        currentLinkedWorkItems: expect.arrayContaining([
          expect.objectContaining({ id: b.id }),
        ]),
      },
    });
  for (const [child, sprint] of [
    [a, first!],
    [b, last!],
  ] as const)
    await updateWorkItem(
      db,
      child.id,
      { sprintId: sprint.iterationId },
      { today: '2026-12-01' },
    );
  const rows = (
    await getFeaturePage(db, source.featureId!, clock)
  ).dependencies.external.filter((r) => r.externalDependencyId === e.id);
  expect(rows.map((r) => r.sprintTimingStatus).sort()).toEqual([
    'late',
    'on_time',
  ]);
  const snapshot = await db
    .select()
    .from(workItems)
    .where(eq(workItems.id, a.id));
  expect(
    (await board()).planChecks.some(
      (i) => i.kind === 'cross_team' && i.dependencyId === e.id,
    ),
  ).toBe(true);
  const { externalDependency: arrived } = await ext.updateExternalDependency(
    db,
    e.id,
    { expectedMutationVersion: shared.mutationVersion, status: 'arrived' },
  );
  const after = await board();
  expect(
    after.planChecks.some(
      (i) => i.kind === 'cross_team' && i.dependencyId === e.id,
    ),
  ).toBe(false);
  expect(
    after.dependencyLines
      .filter((l) => l.fromNodeId === e.id)
      .map((l) => l.style),
  ).toEqual(['cross_scope', 'cross_scope']);
  expect(
    await db.select().from(workItems).where(eq(workItems.id, a.id)),
  ).toEqual(snapshot);
  expect(
    (
      await ext.deleteExternalDependency(db, e.id, {
        ...confirm,
        expectedMutationVersion: arrived.mutationVersion,
        expectedLinkedWorkItemIds: [b.id, a.id],
      })
    ).unlinkedWorkItemIds.sort(),
  ).toEqual([a.id, b.id].sort());
});
it('rechecks visibility before moving, isolates layouts and allows ended Sprint drops', async () => {
  const b = await board();
  const [first, second] = b.sprints;
  const e = await make([source.id], {
    boardTeamId: source.teamId,
    landingSprintId: second!.iterationId,
    expectedDate: '2027-03-01',
  });
  const [otherPi] = await db
    .select()
    .from(pis)
    .where(and(eq(pis.trainId, source.trainId), eq(pis.name, 'PI 2')));
  const data = {
    ...scope,
    targetIterationId: first!.iterationId,
    expectedMutationVersion: 1,
    xPx: 18,
    yPx: 20,
  };
  const before = await db.select().from(boardPlacements);
  for (const change of [{ teamId: remote.teamId }, { piId: otherPi!.id }])
    await expect(
      ext.moveExternalDependencySprint(db, e.id, { ...data, ...change }, clock),
    ).rejects.toMatchObject({ status: 409 });
  expect(await db.select().from(boardPlacements)).toEqual(before);
  expect(
    (
      await db
        .select()
        .from(externalDependencies)
        .where(eq(externalDependencies.id, e.id))
    )[0],
  ).toMatchObject({ landingSprintId: e.landingSprintId, mutationVersion: 1 });
  const placement = {
    ...scope,
    view: 'stories',
    subjectType: 'external_dependency',
    subjectId: e.id,
    visualLaneKey: lane,
    xPx: 18,
    yPx: 20,
  };
  const mirror = b.crossTeamMirrors.find((m) => m.id === remote.id)!;
  const local = {
    ...placement,
    subjectType: 'cross_team_mirror',
    subjectId: remote.id,
    iterationId: b.sprints[mirror.sprintIndex]!.iterationId,
  };
  await expect(
    saveBoardPlacement(
      db,
      {
        ...local,
        iterationId: b.sprints.find((s) => s.iterationId !== local.iterationId)!
          .iterationId,
      },
      clock,
    ),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    saveBoardPlacement(db, { ...local, xPx: 299 }, clock),
  ).rejects.toMatchObject({ status: 400 });
  await saveBoardPlacement(db, local, clock);
  expect(
    (await board()).crossTeamMirrors.find((m) => m.id === remote.id),
  ).toMatchObject({
    sourceSprintId: mirror.sourceSprintId,
    sprintIndex: mirror.sprintIndex,
    placement: { xPx: local.xPx, yPx: local.yPx, isAutoPlaced: false },
  });
  await expect(
    saveBoardPlacement(
      db,
      { ...placement, iterationId: first!.iterationId },
      clock,
    ),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    saveBoardPlacement(
      db,
      { ...placement, subjectType: 'cross_team_mirror', subjectId: remote.id },
      clock,
    ),
  ).rejects.toMatchObject({ status: 409 });
  await saveBoardPlacement(
    db,
    { ...placement, iterationId: e.landingSprintId },
    clock,
  );
  await saveLaneHeight(
    db,
    { ...scope, view: 'stories', laneKey: lane, heightPx: 1400 },
    clock,
  );
  expect((await board()).lanes.at(-1)?.savedHeightPx).toBe(1400);
  await ext.linkExternalDependency(db, e.id, { workItemId: remote.id });
  const visible = async (teamId: string) =>
    (await board(teamId)).externalTrackers.find((t) => t.id === e.id);
  expect(await visible(remote.teamId)).toBeDefined();
  await ext.moveExternalDependencySprint(
    db,
    e.id,
    { ...data, expectedMutationVersion: 2 },
    clock,
  );
  expect(await visible(source.teamId)).toMatchObject({
    expectedDate: '2027-03-01',
    landingSprintId: first!.iterationId,
    placement: { xPx: 18, yPx: 20, isAutoPlaced: false },
  });
  expect(await visible(remote.teamId)).toMatchObject({ sprintIndex: 0 });
  await ext.unlinkExternalDependency(db, e.id, remote.id);
  expect(await visible(remote.teamId)).toBeUndefined();
  await removeWorkItem(
    db,
    source.id,
    { reason: 'Superseded by another item' },
    clock,
  );
  expect(await visible(source.teamId)).toBeUndefined();
  expect(
    (
      await ext.listArtExternalDependencies(db, { trainId: source.trainId })
    ).externalDependencies.some((r) => r.id === e.id),
  ).toBe(true);
  await restoreWorkItem(db, source.id, {}, clock);
  expect(await visible(source.teamId)).toBeDefined();
});
it('retains foreign links without a tracker, applies consumer offset and skips foreign copies', async () => {
  const c = await copy('Transferred');
  const e = await make([c.id], { landingSprintId: source.sprintId });
  const outgoing = await make([c.id], {
    direction: 'successor',
    landingSprintId: source.sprintId,
  });
  await edge(remote.id, c.id);
  await moveWorkItemTeam(
    db,
    c.id,
    {
      targetTrainId: foreign.trainId,
      targetTeamId: foreign.teamId,
      targetProjectId: foreign.projectId,
      targetCategoryId: foreign.categoryId,
      expectedMutationVersion: 0,
    },
    clock,
  );
  await updateWorkItem(db, c.id, { sprintId: foreign.sprintId }, clock);
  expect(
    (await detail(c.id)).dependencies.external.find(
      (r) => r.externalDependencyId === e.id,
    )?.sprintTimingStatus,
  ).toBe('same_sprint');
  await db
    .update(teams)
    .set({ sprintOffsetWorkdays: -1 })
    .where(eq(teams.id, foreign.teamId));
  expect(
    (await detail(c.id)).dependencies.external.find(
      (r) => r.externalDependencyId === e.id,
    )?.sprintTimingStatus,
  ).toBe('late');
  expect(
    (await detail(c.id)).dependencies.external.find(
      (r) => r.externalDependencyId === outgoing.id,
    )?.sprintTimingStatus,
  ).toBe('same_sprint');
  const moved = await readTeamPiBoard(
    db,
    { teamId: foreign.teamId, piId: foreign.piId },
    clock,
  );
  expect(moved.externalTrackers).toEqual([]);
  expect(moved.planChecks).toContainEqual(
    expect.objectContaining({ kind: 'cross_team', dependencyId: e.id }),
  );
  expect(
    (
      await duplicateWorkItem(
        db,
        c.id,
        { title: 'Foreign copy', copyDependencies: true },
        clock,
      )
    ).dependencies.external,
  ).toEqual([]);
  await ext.unlinkExternalDependency(db, e.id, c.id);
  await expect(
    ext.linkExternalDependency(db, e.id, { workItemId: c.id }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    await db.$count(
      workItemDependencies,
      eq(workItemDependencies.toWorkItemId, c.id),
    ),
  ).toBe(1);
  await ext.createExternalDependency(db, {
    trainId: foreign.trainId,
    title: 'Guard',
    provider: 'Partner',
    landingSprintId: foreign.sprintId,
  });
  for (const op of [
    () => deleteTrain(db, foreign.trainId),
    () => deleteIteration(db, foreign.sprintId!),
  ])
    await expect(op()).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('external dependency'),
    });
});

it('invalidates saved mirrors on Sprint changes and keeps the same consumers', async () => {
  const before = await board();
  const mirror = before.crossTeamMirrors.find((c) => c.id === remote.id)!;
  const sprintId = before.sprints.at(-1)!.iterationId;
  await saveLaneHeight(
    db,
    { ...scope, view: 'stories', laneKey: lane, heightPx: 1400 },
    clock,
  );
  const saved = () =>
    db.$count(boardPlacements, eq(boardPlacements.subjectId, remote.id));
  expect(await saved()).toBeGreaterThan(0);
  await updateWorkItem(db, remote.id, { sprintId }, clock);
  expect(await saved()).toBe(0);
  expect(
    (await board()).crossTeamMirrors.find((c) => c.id === remote.id),
  ).toMatchObject({
    sourceSprintId: sprintId,
    consumingWorkItems: mirror.consumingWorkItems,
  });
});

const tracker = async (id: string) =>
  (
    await db
      .select()
      .from(externalDependencies)
      .where(eq(externalDependencies.id, id))
  )[0]!;
const briefRows = () =>
  db.transaction((tx) =>
    readTeamPiBriefDependenciesInTx(tx, scope.teamId, scope.piId, clock.today),
  );
const early = { today: '2026-12-01' };
it('swaps and retargets an edge without losing notes or allowing duplicates and cycles', async () => {
  const a = await copy('A'),
    b = await copy('B'),
    c = await copy('C');
  const { dependency: d } = await internal.createInternalDependency(db, {
    fromWorkItemId: a.id,
    toWorkItemId: b.id,
    note: 'Legacy',
  });
  const edit = (from: string, to: string) =>
    internal.updateInternalDependency(db, d.id, {
      expectedFromWorkItemId: b.id,
      expectedToWorkItemId: a.id,
      fromWorkItemId: from,
      toWorkItemId: to,
    });
  const swapped = await internal.updateInternalDependency(db, d.id, {
    ...preview(d),
    fromWorkItemId: b.id,
    toWorkItemId: a.id,
    name: 'Supply',
  });
  expect(swapped.dependency).toMatchObject({ name: 'Supply', note: 'Legacy' });
  await edge(c.id, a.id);
  await expect(edit(c.id, a.id)).rejects.toMatchObject({ status: 409 });
  await expect(edit(a.id, c.id)).rejects.toMatchObject({ status: 409 });
  await edit(b.id, remote.id);
  expect(await briefRows()).toContainEqual(
    expect.objectContaining({
      dependencyId: d.id,
      displayName: 'Supply',
      direction: 'out',
    }),
  );
});

it('places incoming at earliest and outgoing at latest, preserving arrival history and manual drag', async () => {
  const a = await copy('Early'),
    b = await copy('Late');
  const s = (await board()).sprints;
  const first = s[0]!.iterationId,
    last = s[2]!.iterationId;
  await updateWorkItem(db, a.id, { sprintId: first }, early);
  await updateWorkItem(db, b.id, { sprintId: last }, early);
  const ids = [a.id, b.id];
  const { id } = await make(ids);
  const patch = async (fields: object) => {
    await ext.updateExternalDependency(
      db,
      id,
      {
        expectedMutationVersion: (await tracker(id)).mutationVersion,
        expectedLinkedWorkItemIds: ids,
        ...fields,
      },
      clock,
    );
    return tracker(id);
  };
  expect((await tracker(id)).landingSprintId).toBe(first);
  const arrived = await patch({ status: 'arrived' });
  expect(arrived.lastArrivedAt).toBeTruthy();
  expect(await patch({ direction: 'successor' })).toMatchObject({
    landingSprintId: last,
    lastArrivedAt: arrived.lastArrivedAt,
    status: 'upcoming',
  });
  expect(await patch({ direction: 'predecessor' })).toMatchObject({
    landingSprintId: first,
    status: 'upcoming',
    lastArrivedAt: arrived.lastArrivedAt,
  });
  const out = await make(ids, { direction: 'successor' });
  expect(out.landingSprintId).toBe(last);
  const read = await board();
  const line = read.dependencyLines.find(
    (row) => row.fromNodeId === b.id && row.toNodeId === out.id,
  );
  expect(line).toMatchObject({
    fromNodeType: 'work_item',
    toNodeType: 'external_dependency',
  });
  expect(line).not.toHaveProperty('toWorkItemId');
  expect(
    read.planChecks.some(
      (r) => 'dependencyId' in r && r.dependencyId === out.id,
    ),
  ).toBe(false);
  const drag = {
    ...scope,
    targetIterationId: first,
    xPx: 18,
    yPx: 20,
    expectedMutationVersion: out.mutationVersion,
  };
  await expect(
    ext.moveExternalDependencySprint(
      db,
      out.id,
      { ...drag, teamId: remote.teamId },
      clock,
    ),
  ).rejects.toMatchObject({ status: 409 });
  await ext.moveExternalDependencySprint(db, out.id, drag, clock);
  expect((await board()).planChecks).toContainEqual(
    expect.objectContaining({ dependencyId: out.id, kind: 'cross_team' }),
  );
  expect(await briefRows()).toContainEqual(
    expect.objectContaining({
      dependencyId: out.id,
      direction: 'out',
      calendarStatus: null,
      sprintTimingStatus: 'late',
    }),
  );
  await ext.unlinkExternalDependency(db, out.id, a.id);
  await updateWorkItem(db, b.id, { sprintId: s[1]!.iterationId }, early);
  await ext.updateExternalDependency(
    db,
    out.id,
    {
      title: 'Changed',
      contact: 'Bob',
      expectedMutationVersion: (await tracker(out.id)).mutationVersion,
    },
    clock,
  );
  expect(await tracker(out.id)).toMatchObject({
    landingSprintId: first,
    landingSprintManual: true,
  });
  expect(
    (await patch({ expectedDate: '2099-01-01' })).landingSprintId,
  ).toBeNull();
  expect((await patch({ expectedDate: null })).landingSprintId).toBe(first);
});

it('follows backlog moves, board drops, sprint edits and soft removal', async () => {
  const a = await copy('Moving');
  const { id } = await make([a.id]);
  const [first, second] = (await board()).sprints;
  const move = { ...scope, workItemId: a.id };
  await moveBacklogItem(
    db,
    {
      ...move,
      expectedMutationVersion: 0,
      targetSprintId: first!.iterationId,
      placement: { mode: 'end' },
    },
    early,
  );
  expect((await tracker(id)).landingSprintId).toBe(first!.iterationId);
  await dropBoardWorkItem(
    db,
    {
      ...move,
      expectedMutationVersion: 1,
      targetSprintId: second!.iterationId,
      action: 'move',
      xPx: 18,
      yPx: 50,
    },
    early,
  );
  expect((await tracker(id)).landingSprintId).toBe(second!.iterationId);
  await removeWorkItem(
    db,
    a.id,
    { reason: 'Superseded by another item' },
    clock,
  );
  expect((await tracker(id)).landingSprintId).toBeNull();
  await restoreWorkItem(db, a.id, {}, clock);
  expect((await tracker(id)).landingSprintId).toBe(second!.iterationId);
  await updateWorkItem(db, a.id, { sprintId: null }, early);
  expect((await tracker(id)).landingSprintId).toBeNull();
});

it('recomputes calendar gaps and active sprint membership after cadence writes', async () => {
  const pi = await createPi(db, {
    trainId: source.trainId,
    name: 'Future',
    startDate: '2036-01-01',
    endDate: '2036-01-31',
  });
  const sprint = (name: string, start: string, end: string) =>
    createIteration(db, pi.id, {
      name,
      kind: 'development',
      startDate: '2036-01-' + start,
      endDate: '2036-01-' + end,
    });
  const dated = async (expectedDate: string) =>
    (await make([], { expectedDate })).id;
  const landing = async (id: string) => (await tracker(id)).landingSprintId;
  const inside = await dated('2036-01-10');
  expect(await landing(inside)).toBeNull();
  const first = await sprint('First', '07', '11');
  expect(await landing(inside)).toBe(first.id);
  const tail = await sprint('Tail', '21', '25');
  expect(await landing(await dated('2036-01-12'))).toBe(first.id);
  for (const date of ['2000-01-01', '2036-01-03', '2036-01-28'])
    expect(await landing(await dated(date))).toBeNull();
  const gap = await dated('2036-01-16');
  expect(await landing(gap)).toBe(first.id);
  const held = await make([], {
    expectedDate: '2036-01-19',
    landingSprintId: first.id,
  });
  const heldStays = async () =>
    expect(await tracker(held.id)).toMatchObject({
      landingSprintId: first.id,
      landingSprintManual: true,
    });
  const mid = await sprint('Middle', '14', '18');
  expect(await landing(gap)).toBe(mid.id);
  await heldStays();
  const a = await copy('Future item');
  await updateWorkItem(db, a.id, { sprintId: mid.id }, early);
  const auto = await make([a.id]);
  const manual = await make([a.id], { landingSprintId: first.id });
  await ext.updateExternalDependency(
    db,
    manual.id,
    { expectedMutationVersion: 1, status: 'arrived' },
    clock,
  );
  await updateIteration(db, mid.id, { recordStatus: 'archived' });
  expect(await landing(gap)).toBeNull();
  expect(await landing(auto.id)).toBeNull();
  await heldStays();
  await updateIteration(db, mid.id, { recordStatus: 'active' });
  expect(await landing(gap)).toBe(mid.id);
  expect(await landing(auto.id)).toBe(mid.id);
  await heldStays();
  const b = await copy('Tail item');
  await updateWorkItem(db, b.id, { sprintId: tail.id }, early);
  const undated = await make([a.id, b.id]);
  expect(await landing(undated.id)).toBe(mid.id);
  const moveMid = (start: string, end: string) =>
    updateIteration(db, mid.id, {
      startDate: '2036-01-' + start,
      endDate: '2036-01-' + end,
    });
  await moveMid('28', '29');
  expect(await landing(undated.id)).toBe(tail.id);
  await heldStays();
  await moveMid('17', '18');
  expect(await landing(undated.id)).toBe(mid.id);
  await heldStays();
  await updateWorkItem(db, b.id, { sprintId: null }, early);
  expect(await landing(gap)).toBe(first.id);
  expect(await landing(auto.id)).toBe(mid.id);
  const weekend = await dated('2036-01-19');
  expect(await landing(weekend)).toBe(mid.id);
  await deleteIteration(db, tail.id);
  expect(await landing(weekend)).toBeNull();
  await heldStays();
  await updatePi(db, pi.id, { recordStatus: 'archived' });
  await heldStays();
  expect(await landing(inside)).toBeNull();
  expect(await landing(auto.id)).toBeNull();
  expect(await landing(manual.id)).toBe(first.id);
  await updatePi(db, pi.id, { recordStatus: 'active' });
  await heldStays();
  expect(await landing(inside)).toBe(first.id);
  expect(await landing(auto.id)).toBe(mid.id);
  expect(await tracker(manual.id)).toMatchObject({
    landingSprintId: first.id,
    landingSprintManual: true,
  });
});

const operations = ['pi', 'feature', 'team', 'delete', 'undo', 'restore'];
it.each(operations)(
  'reconciles direct and shared risk links on %s',
  async (operation) => {
    const a = await copy('Risk ' + operation);
    if (operation !== 'feature')
      await db
        .update(workItems)
        .set({ piId: scope.piId, sprintId: source.sprintId })
        .where(eq(workItems.id, a.id));
    const { dependency: d } = await edge(a.id, remote.id);
    // Same Team: stays relevant unless the edge itself is deleted.
    const { dependency: kept } = await edge(a.id, source.id);
    const alone = await make([a.id]),
      shared = await make([a.id, source.id]);
    const riskId = crypto.randomUUID();
    await db.insert(risks).values({
      id: riskId,
      ...scope,
      trainId: source.trainId,
      title: 'Delivery',
      riskKey: 'R-9' + operations.indexOf(operation),
    });
    await db.insert(riskLinks).values([
      { riskId, targetType: 'work_item', targetId: a.id },
      { riskId, targetType: 'internal_dependency', targetId: d.id },
      { riskId, targetType: 'internal_dependency', targetId: kept.id },
      { riskId, targetType: 'external_dependency', targetId: alone.id },
      { riskId, targetType: 'external_dependency', targetId: shared.id },
    ]);
    const links = () =>
      db.select().from(riskLinks).where(eq(riskLinks.riskId, riskId));
    const confirm = {
      expectedMutationVersion: 0,
      expectedAffectedRiskIds: [riskId],
    };
    if (operation === 'restore') {
      await removeWorkItem(
        db,
        a.id,
        { reason: 'Superseded by another item' },
        clock,
      );
      await updateWorkItem(db, a.id, { title: 'Still removed' }, clock);
      expect(await links()).toHaveLength(5);
      await restoreWorkItem(db, a.id, {}, clock);
      expect(await links()).toHaveLength(5);
      return;
    }
    const drift = {
      status: 409,
      current: {
        currentAffectedRisks: [expect.objectContaining({ riskId })],
      },
    };
    if (operation === 'delete') {
      await expect(
        deleteWorkItem(
          db,
          a.id,
          { ...confirm, expectedAffectedRiskIds: [] },
          clock,
        ),
      ).rejects.toMatchObject(drift);
      await deleteWorkItem(db, a.id, confirm, clock);
    } else if (operation === 'undo')
      await undoDuplicateWorkItem(db, a.id, clock);
    else if (operation === 'team') {
      const move = {
        targetTrainId: foreign.trainId,
        targetTeamId: foreign.teamId,
        targetProjectId: foreign.projectId,
        targetCategoryId: foreign.categoryId,
        ...confirm,
      };
      await expect(
        moveWorkItemTeam(
          db,
          a.id,
          { ...move, expectedAffectedRiskIds: [] },
          early,
        ),
      ).rejects.toMatchObject(drift);
      await moveWorkItemTeam(db, a.id, move, early);
    } else {
      const [next] = await db
        .select()
        .from(pis)
        .where(and(eq(pis.trainId, source.trainId), eq(pis.name, 'PI 2')));
      if (operation === 'feature') {
        const [original] = await db
          .select()
          .from(features)
          .where(eq(features.id, source.featureId!));
        const featureId = crypto.randomUUID();
        await db.insert(features).values({
          ...original!,
          id: featureId,
          featureKey: 'F-9999',
          name: 'Later',
          piId: next!.id,
        });
        await updateWorkItem(db, a.id, { featureId }, early);
      } else {
        const [later] = await db
          .select()
          .from(iterations)
          .where(eq(iterations.piId, next!.id));
        await updateWorkItem(db, a.id, { sprintId: later!.id }, early);
      }
    }
    const survivors = ['delete', 'undo'].includes(operation)
      ? [shared.id]
      : [shared.id, kept.id];
    expect((await links()).map((l) => l.targetId).sort()).toEqual(
      survivors.sort(),
    );
    const events = await db
      .select()
      .from(riskHistoryEvents)
      .where(eq(riskHistoryEvents.riskId, riskId));
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.eventType === 'links_changed')).toBe(true);
    expect(
      await db.select().from(risks).where(eq(risks.id, riskId)),
    ).toMatchObject([{ mutationVersion: 1 + events.length }]);
    if (['team', 'delete', 'undo'].includes(operation))
      expect((await tracker(alone.id)).landingSprintId).toBeNull();
  },
);

async function teamRisk(riskKey: string, targetType: string, targetId: string) {
  const id = crypto.randomUUID();
  await db.insert(risks).values({
    id,
    ...scope,
    trainId: source.trainId,
    title: 'Delivery',
    riskKey,
  });
  await db.insert(riskLinks).values({
    riskId: id,
    targetType: targetType as typeof riskLinks.$inferInsert.targetType,
    targetId,
  });
  return {
    links: () => db.select().from(riskLinks).where(eq(riskLinks.riskId, id)),
    row: async () =>
      (await db.select().from(risks).where(eq(risks.id, id)))[0]!,
    history: () =>
      db
        .select()
        .from(riskHistoryEvents)
        .where(eq(riskHistoryEvents.riskId, id)),
  };
}

it('keeps a retargeted edge risk link only while an endpoint is in scope', async () => {
  const a = await copy('Retarget A'),
    b = await copy('Retarget B'),
    c = await copy('Retarget C');
  const { dependency: d } = await edge(a.id, b.id);
  const risk = await teamRisk('R-10', 'internal_dependency', d.id);
  const { dependency: inScope } = await internal.updateInternalDependency(
    db,
    d.id,
    { ...preview(d), toWorkItemId: c.id },
  );
  expect(await risk.links()).toHaveLength(1);
  expect(await risk.row()).toMatchObject({ mutationVersion: 1 });
  expect(await risk.history()).toEqual([]);
  await internal.updateInternalDependency(db, d.id, {
    ...preview(inScope),
    fromWorkItemId: remote.id,
    toWorkItemId: foreign.id,
  });
  expect(await risk.links()).toEqual([]);
  expect(await risk.row()).toMatchObject({ mutationVersion: 2 });
  expect(await risk.history()).toMatchObject([{ eventType: 'links_changed' }]);
});

it('leaves an ART-level risk link out of Team move confirmation', async () => {
  const a = await copy('ART risk');
  const riskId = crypto.randomUUID();
  await db.insert(risks).values({
    id: riskId,
    scopeType: 'art',
    trainId: source.trainId,
    piId: scope.piId,
    title: 'ART delivery',
    riskKey: 'R-11',
  });
  await db
    .insert(riskLinks)
    .values({ riskId, targetType: 'work_item', targetId: a.id });
  await moveWorkItemTeam(
    db,
    a.id,
    {
      targetTrainId: source.trainId,
      targetTeamId: remote.teamId,
      expectedMutationVersion: 0,
      expectedAffectedRiskIds: [],
    },
    early,
  );
  expect(
    await db.select().from(riskLinks).where(eq(riskLinks.riskId, riskId)),
  ).toMatchObject([{ targetId: a.id }]);
});

it('takes row locks on work items, then external dependencies, then risks', async () => {
  const statements: string[] = [];
  const params: unknown[][] = [];
  // PGlite has one session, so assert statement order instead of deadlocking.
  const logged = drizzle(client, {
    logger: {
      logQuery: (query, values) => {
        statements.push(query);
        params.push(values);
      },
    },
  });
  const lockOrder = async (write: () => Promise<unknown>) => {
    statements.length = 0;
    await write();
    return statements
      .filter((q) => /\bfor update\b/i.test(q))
      .map((q) => /\bfrom\s+"(\w+)"/i.exec(q)?.[1]);
  };
  const expectBefore = (
    tables: (string | undefined)[],
    first: string,
    second: string,
  ) => {
    expect(tables.indexOf(first), tables.join()).toBeGreaterThanOrEqual(0);
    expect(tables.indexOf(second), tables.join()).toBeGreaterThan(
      tables.indexOf(first),
    );
  };
  const a = await copy('Lock A'),
    b = await copy('Lock B');
  const { id } = await make([a.id]);
  const version = async () => ({
    expectedMutationVersion: (await tracker(id)).mutationVersion,
  });
  const link = () =>
    ext.linkExternalDependency(logged, id, { workItemId: b.id });
  const writes = [
    link,
    () => ext.unlinkExternalDependency(logged, id, b.id),
    async () => {
      await link();
      const fields = { ...(await version()), unlinkWorkItemIds: [b.id] };
      statements.length = 0;
      await ext.updateExternalDependency(logged, id, fields);
    },
    async () => {
      const confirmation = {
        ...(await version()),
        confirmed: true,
        expectedLinkedWorkItemIds: [a.id],
        expectedLinkedRiskIds: [],
      };
      await ext.deleteExternalDependency(logged, id, confirmation);
    },
  ];
  for (const write of writes)
    expectBefore(await lockOrder(write), 'work_items', 'external_dependencies');
  await make([a.id]);
  await edge(a.id, b.id);
  params.length = 0;
  expectBefore(
    await lockOrder(() =>
      deleteWorkItem(logged, a.id, { expectedAffectedRiskIds: [] }, clock),
    ),
    'external_dependencies',
    'risks',
  );
  const locks = (table: string) =>
    statements.findIndex(
      (q, i) =>
        /\bfor update\b/i.test(q) &&
        q.includes('from "' + table + '"') &&
        (table !== 'work_items' || params[i]!.includes(b.id)),
    );
  expect(locks('work_items')).toBeGreaterThanOrEqual(0);
  expect(locks('work_items')).toBeLessThan(locks('external_dependencies'));
});

it('lists linked work items in key order past WI-99', async () => {
  const items = [await copy('Key 100'), await copy('Key 99')];
  for (const [index, key] of ['WI-9100', 'WI-990'].entries())
    await db
      .update(workItems)
      .set({ workItemKey: key })
      .where(eq(workItems.id, items[index]!.id));
  const need = await make(items.map((item) => item.id));
  expect(need.linkedWorkItems.map((item) => item.workItemKey)).toEqual([
    'WI-990',
    'WI-9100',
  ]);
});

it('keeps both mirrors visible after an owner board drop and recovers duplicate saved slots', async () => {
  const items = await db
    .select()
    .from(workItems)
    .where(eq(workItems.teamId, remote.teamId));
  const moving = items.find((i) => i.id === remote.id)!;
  const dest = items.find((i) => i.title === 'Set a default delivery address')!;
  expect(moving.sprintId).not.toBe(dest.sprintId);
  const save = (subjectId: string, iterationId: string | null) =>
    saveBoardPlacement(
      db,
      {
        ...scope,
        view: 'stories',
        subjectType: 'cross_team_mirror',
        visualLaneKey: lane,
        xPx: 18,
        yPx: 16,
        subjectId,
        iterationId,
      },
      clock,
    );
  await save(moving.id, moving.sprintId);
  await save(dest.id, dest.sprintId);
  await dropBoardWorkItem(
    db,
    {
      teamId: moving.teamId,
      piId: scope.piId,
      workItemId: moving.id,
      targetSprintId: dest.sprintId,
      action: 'move',
      xPx: 18,
      yPx: 50,
      expectedMutationVersion: moving.mutationVersion,
    },
    early,
  );
  const positions = async () => {
    const mirrors = (await board()).crossTeamMirrors;
    const a = mirrors.find((m) => m.id === moving.id)!;
    const b = mirrors.find((m) => m.id === dest.id)!;
    expect(a.sprintIndex).toBe(b.sprintIndex);
    expect(
      Math.abs(a.placement.xPx - b.placement.xPx) >= 232 ||
        Math.abs(a.placement.yPx - b.placement.yPx) >= 92,
    ).toBe(true);
    return [a.placement, b.placement];
  };
  expect(await positions()).toMatchObject([
    { isAutoPlaced: true },
    { isAutoPlaced: false, xPx: 18, yPx: 16 },
  ]);
  await save(moving.id, dest.sprintId);
  await positions();
});
