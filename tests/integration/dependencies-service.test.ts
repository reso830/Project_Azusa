import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { and, eq } from 'drizzle-orm';
import { it, expect, beforeAll, afterAll } from 'vitest';
import { seedMockData } from '../../scripts/db/mock-data';
import {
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
  readTeamPiBoard,
  saveBoardPlacement,
  saveLaneHeight,
} from '@/application/pi-board/pi-board-service';
import { deleteTrain } from '@/application/organization/organization-service';
import { deleteIteration } from '@/application/organization/cadence-service';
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
      await internal.deleteInternalDependency(db, r.value.dependency.id);
  await edge(b.id, c.id);
  await internal.updateInternalDependency(db, ab.id, {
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
  await internal.deleteInternalDependency(db, ab.id);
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
  expect(edited.landingSprintId).toBe(e.landingSprintId);
  const { externalDependency: shared } = await ext.linkExternalDependency(
    db,
    e.id,
    { workItemId: b.id },
  );
  const confirm = {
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
      currentLinkedWorkItems: expect.arrayContaining([
        expect.objectContaining({ id: b.id }),
      ]),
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
    (await detail(c.id)).dependencies.external[0]?.sprintTimingStatus,
  ).toBe('same_sprint');
  await db
    .update(teams)
    .set({ sprintOffsetWorkdays: -1 })
    .where(eq(teams.id, foreign.teamId));
  expect(
    (await detail(c.id)).dependencies.external[0]?.sprintTimingStatus,
  ).toBe('late');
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
