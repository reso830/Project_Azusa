import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { seedMockData } from '../../scripts/db/mock-data';
import { features, workItems, boardPlacements } from '@/persistence/schema';
import {
  readTeamPiBoard,
  saveLaneHeight,
  saveBoardPlacement,
} from '@/application/pi-board/pi-board-service';
import { dropBoardWorkItem } from '@/application/pi-board/pi-board-service';
import {
  createBuffer,
  updateBuffer,
  deleteBuffer,
  moveBufferSprint,
} from '@/application/pi-board/buffer-service';
import {
  iterations,
  workItemHistoryEvents,
  categories,
} from '@/persistence/schema';
import {
  classifyBoardGeometryX,
  evaluateBoardPlanChecks,
} from '@/domain/pi-board';
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from '@/application/categories/category-service';
import {
  createTeam,
  createTrain,
  deleteTrain,
  deleteTeam,
  deleteMember,
} from '@/application/organization/organization-service';
import {
  deleteIteration,
  createPi,
  deletePi,
} from '@/application/organization/cadence-service';
import {
  createFeature,
  deleteFeature,
} from '@/application/registry/registry-service';
import { boardInstances, buffers, teams } from '@/persistence/schema';
import { moveBacklogItem } from '@/application/backlog/backlog-service';
import { updateWorkItem } from '@/application/work-items/work-item-service';
import {
  moveWorkItemTeam,
  removeWorkItem,
  deleteWorkItem,
} from '@/application/work-items/work-item-lifecycle-service';

const client = new PGlite();
const db = drizzle(client);
const clock = { today: '2027-01-03' };
let scope: { teamId: string; piId: string };
let saved: typeof features.$inferSelect;
beforeAll(async () => {
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  await seedMockData(db, clock.today);
  saved = (
    await db.select().from(features).where(eq(features.name, 'Saved cards'))
  )[0]!;
  scope = { teamId: saved.owningTeamId, piId: saved.piId };
}, 90000);
afterAll(() => client.close());

const read = (view = 'stories') =>
  readTeamPiBoard(db, { ...scope, view }, clock);
it('materializes both views without shifting other cards or changing planning data', async () => {
  const b = await read();
  expect(b.boardInstanceId).toBeNull();
  expect(b.planChecks.filter((c) => c.kind === 'load')).toEqual(
    evaluateBoardPlanChecks(b.sprints),
  );
  expect(b.sprints[2]!.plannedSp).toBe(
    [...b.workItems, ...b.buffers]
      .filter((c) => c.sprintIndex === 2)
      .reduce((sum, c) => sum + (c.sizeSp ?? 0), 0),
  );
  const c = b.workItems[0]!;
  const data = {
    ...scope,
    subjectType: 'work_item',
    view: 'stories',
    subjectId: c.id,
    visualLaneKey: c.projectId,
    xPx: c.placement.xPx,
    yPx: 910,
  };
  for (const patch of [
    { xPx: 530 },
    {
      visualLaneKey: b.lanes.find((l) => l.projectId !== c.projectId)!.laneKey,
    },
  ])
    await expect(
      saveBoardPlacement(db, { ...data, ...patch }, clock),
    ).rejects.toThrow();
  await saveBoardPlacement(db, data, clock);
  expect((await read()).workItems).toEqual(
    b.workItems.map((row) => ({
      ...row,
      placement: {
        ...row.placement,
        isAutoPlaced: false,
        ...(row.id === c.id ? { yPx: 910 } : {}),
      },
    })),
  );
  const f = await read('features');
  expect(f.unscheduledFeatureCount).toBe(
    f.features.filter((row) => !row.isScheduledInPi).length,
  );
  const bar = f.features.find((row) => row.isScheduledInPi)!;
  await saveBoardPlacement(
    db,
    {
      ...scope,
      subjectType: 'feature',
      view: 'features',
      subjectId: bar.id,
      visualLaneKey: bar.projectId,
      xPx: 0,
      yPx: 680,
    },
    clock,
  );
  expect((await read('features')).features).toEqual(
    f.features.map((row) =>
      row.id === bar.id ? { ...row, placementY: 680 } : row,
    ),
  );
});
it('avoids collisions across fences and keeps final Sprint Stretch cards inside the board', async () => {
  const b = await read();
  const c = b.workItems.find(
    (row) =>
      !row.isClosed &&
      row.sprintIndex === 1 &&
      row.commitmentType === 'committed',
  )!;
  const last = b.sprints.at(-1)!;
  await updateWorkItem(db, c.id, { commitmentType: 'stretch' }, clock);
  const board = await read();
  const pos = board.workItems.find((row) => row.id === c.id)!.placement;
  expect(pos).toMatchObject({ xPx: 414, isAutoPlaced: true });
  for (const other of [...board.workItems, ...board.buffers]) {
    if (other.id === c.id || other.placement.visualLaneKey !== c.projectId)
      continue;
    if (Math.abs(other.placement.boardXPx - pos.boardXPx) < 232)
      expect(Math.abs(other.placement.yPx - pos.yPx)).toBeGreaterThanOrEqual(
        126,
      );
  }
  await updateWorkItem(db, c.id, { sprintId: last.iterationId }, clock);
  await updateWorkItem(db, c.id, { commitmentType: 'stretch' }, clock);
  const final = (await read()).workItems.find((row) => row.id === c.id)!;
  expect(final.placement.xPx).toBeLessThanOrEqual(298);
  await updateWorkItem(db, c.id, { sprintId: c.sprintId }, clock);
});
it('validates geometry and versions, writes one history per operation and keeps rank', async () => {
  const b = await read();
  const c = b.workItems.find(
    (row) =>
      row.sprintIndex === 1 &&
      !row.isClosed &&
      row.commitmentType === 'committed',
  )!;
  const item = async () =>
    (await db.select().from(workItems).where(eq(workItems.id, c.id)))[0]!;
  const rank = (await item()).backlogRank;
  const history = () =>
    db.$count(
      workItemHistoryEvents,
      eq(workItemHistoryEvents.workItemId, c.id),
    );
  const before = await history();
  const data = {
    ...scope,
    workItemId: c.id,
    expectedMutationVersion: c.mutationVersion,
    action: 'make_stretch',
    targetSprintId: c.sprintId,
    xPx: 356,
    yPx: 450,
  };
  await expect(
    dropBoardWorkItem(db, { ...data, xPx: 298 }, clock),
  ).rejects.toThrow(/coordinates/);
  await expect(
    dropBoardWorkItem(
      db,
      { ...data, targetSprintId: b.sprints.at(-1)!.iterationId },
      clock,
    ),
  ).rejects.toThrow(/following/);
  await expect(
    dropBoardWorkItem(db, data, {
      ...clock,
      isSprintStarted: (_, team, id) =>
        team === scope.teamId && id === c.sprintId,
    }),
  ).rejects.toThrow(/started/);
  for (const [i, action] of [
    'make_stretch',
    'commit',
    'make_stretch',
    'move',
  ].entries()) {
    const stretch = action === 'make_stretch';
    const targetSprintId = i === 2 ? b.sprints[2]!.iterationId : c.sprintId;
    const result = await dropBoardWorkItem(
      db,
      {
        ...data,
        expectedMutationVersion: c.mutationVersion + i,
        action,
        targetSprintId,
        xPx: stretch ? 356 : 298,
      },
      clock,
    );
    expect(result.workItem.commitmentType).toBe(
      stretch ? 'stretch' : 'committed',
    );
    if (stretch) {
      const expectedMutationVersion = result.workItem.mutationVersion;
      await expect(
        dropBoardWorkItem(
          db,
          { ...data, expectedMutationVersion, targetSprintId },
          clock,
        ),
      ).rejects.toMatchObject({ status: 409 });
      expect((await item()).mutationVersion).toBe(expectedMutationVersion);
      if (targetSprintId === b.sprints.at(-2)!.iterationId) {
        const following = eq(iterations.id, b.sprints.at(-1)!.iterationId);
        await db
          .update(iterations)
          .set({ recordStatus: 'archived' })
          .where(following);
        const position = async () =>
          (await read()).workItems.find((row) => row.id === c.id)!.placement;
        const auto = await position();
        expect(auto.isAutoPlaced).toBe(true);
        expect(auto.xPx).toBeLessThanOrEqual(298);
        await saveLaneHeight(
          db,
          { ...scope, view: 'stories', laneKey: c.projectId, heightPx: 800 },
          clock,
        );
        expect(await position()).toEqual({ ...auto, isAutoPlaced: false });
        await db
          .update(iterations)
          .set({ recordStatus: 'active' })
          .where(following);
      }
    }
    expect(await history()).toBe(before + i + 1);
    expect((await item()).backlogRank).toBe(rank);
    await expect(dropBoardWorkItem(db, data, clock)).rejects.toThrow(/changed/);
  }
});
it('rejects Closed and Ended assignments but allows a normalized move out of an Ended Sprint', async () => {
  const b = await read();
  const ended = b.workItems.find((c) => c.sprintIndex === 0 && !c.isClosed)!;
  const closed = b.workItems.find((c) => c.isClosed)!;
  const data = {
    ...scope,
    workItemId: ended.id,
    expectedMutationVersion: ended.mutationVersion,
    targetSprintId: b.sprints[1]!.iterationId,
    action: 'move',
    xPx: 0,
    yPx: 90,
  };
  await expect(
    dropBoardWorkItem(
      db,
      {
        ...data,
        workItemId: closed.id,
        expectedMutationVersion: closed.mutationVersion,
      },
      clock,
    ),
  ).rejects.toThrow(/Reopen/);
  await expect(
    dropBoardWorkItem(db, { ...data, action: 'make_stretch', xPx: 356 }, clock),
  ).rejects.toThrow(/ended/i);
  const result = await dropBoardWorkItem(db, data, clock);
  await expect(
    dropBoardWorkItem(
      db,
      {
        ...data,
        targetSprintId: ended.sprintId,
        expectedMutationVersion: result.workItem.mutationVersion,
      },
      clock,
    ),
  ).rejects.toThrow(/ended/i);
});
it('guards Buffer lanes, categories, versions, and Sprint changes', async () => {
  const b = await read();
  const existing = b.buffers[0]!;
  const data = {
    ...scope,
    categoryId: existing.categoryId,
    holderMemberId: existing.holder!.id,
    iterationId: existing.iterationId,
    sizeSp: 5,
    title: 'Reserve',
    visualLaneKey: b.lanes[0]!.laneKey,
  };
  const [overhead] = await db
    .select()
    .from(categories)
    .where(eq(categories.kind, 'overhead'));
  await expect(
    createBuffer(db, { ...data, categoryId: overhead!.id }, clock),
  ).rejects.toThrow(/development/);
  await expect(
    createBuffer(db, { ...data, visualLaneKey: crypto.randomUUID() }, clock),
  ).rejects.toThrow(/lane/);
  const { buffer } = await createBuffer(db, data, clock);
  const edit = { expectedMutationVersion: 1, title: 'Edited' };
  await expect(
    updateBuffer(
      db,
      buffer.id,
      { ...edit, iterationId: data.iterationId },
      clock,
    ),
  ).rejects.toThrow();
  expect(
    (await updateBuffer(db, buffer.id, edit, clock)).buffer.mutationVersion,
  ).toBe(2);
  await expect(updateBuffer(db, buffer.id, edit, clock)).rejects.toThrow(
    /changed/,
  );
  const move = {
    ...scope,
    expectedMutationVersion: 2,
    targetIterationId: b.sprints[1]!.iterationId,
    visualLaneKey: b.lanes.filter((l) => !l.isExternalDependenciesLane).at(-1)!
      .laneKey,
    xPx: 10,
    yPx: 200,
  };
  await expect(
    moveBufferSprint(
      db,
      buffer.id,
      { ...move, targetIterationId: b.sprints[0]!.iterationId },
      clock,
    ),
  ).rejects.toThrow(/ended/i);
  await expect(
    moveBufferSprint(
      db,
      buffer.id,
      { ...move, visualLaneKey: crypto.randomUUID() },
      clock,
    ),
  ).rejects.toThrow(/lane/);
  expect(
    (await moveBufferSprint(db, buffer.id, move, clock)).buffer,
  ).toMatchObject({ mutationVersion: 3, iterationId: move.targetIterationId });
  await expect(
    deleteBuffer(db, buffer.id, { expectedMutationVersion: 2 }, clock),
  ).rejects.toThrow(/changed/);
  await deleteBuffer(db, buffer.id, { expectedMutationVersion: 3 }, clock);
});
it('anchors persisted Work Items and Buffers to Sprint IDs after archive and reinsertion', async () => {
  const buffer = (await read()).buffers[0]!;
  await saveBoardPlacement(
    db,
    {
      ...scope,
      view: 'stories',
      subjectType: 'buffer',
      subjectId: buffer.id,
      visualLaneKey: buffer.placement.visualLaneKey,
      xPx: 100,
      yPx: 600,
    },
    clock,
  );
  const before = await read();
  const [earlier] = await db
    .insert(iterations)
    .values({
      piId: scope.piId,
      name: 'Earlier',
      startDate: '2026-11-30',
      endDate: '2026-12-11',
    })
    .returning();
  const shifted = await read();
  expect(shifted.buffers[0]!.placement).toMatchObject({
    xPx: 100,
    boardXPx: 100 + 530 * (buffer.sprintIndex + 1),
  });
  expect(shifted.workItems.map((c) => c.placement.boardXPx)).toEqual(
    before.workItems.map((c) => c.placement.boardXPx + 530),
  );
  for (const recordStatus of ['archived', 'active'] as const) {
    await db
      .update(iterations)
      .set({ recordStatus })
      .where(eq(iterations.id, buffer.iterationId));
    const current = await read();
    expect(current.buffers.length).toBe(
      recordStatus === 'archived' ? 0 : before.buffers.length,
    );
    for (const card of [...current.workItems, ...current.buffers]) {
      const old = [...before.workItems, ...before.buffers].find(
        (row) => row.id === card.id,
      )!;
      expect(card.placement.xPx).toBe(old.placement.xPx);
      expect(
        classifyBoardGeometryX(
          card.placement.boardXPx,
          current.sprints.length,
          'holder' in card ? 'buffer' : 'work_item',
        )?.sprintIndex,
      ).toBe(card.sprintIndex);
    }
  }
  await db.delete(iterations).where(eq(iterations.id, earlier!.id));
  expect((await read()).buffers[0]!.placement).toEqual(
    before.buffers[0]!.placement,
  );
});

it('protects Buffer references while allowing category archival', async () => {
  const b = await read();
  const c = b.buffers[0]!;
  const category = await createCategory(db, {
    trainId: saved.trainId,
    name: 'Reserve',
    shortLabel: 'RS',
    color: '#123456',
    kind: 'development',
    semanticRole: 'standard',
  });
  await createBuffer(
    db,
    {
      ...scope,
      categoryId: category.id,
      holderMemberId: c.holder!.id,
      iterationId: c.iterationId,
      title: 'Guard',
      sizeSp: 1,
    },
    clock,
  );
  for (const op of [
    () => deleteTrain(db, saved.trainId),
    () => deleteTeam(db, scope.teamId),
    () => deleteMember(db, c.holder!.id),
    () => deleteIteration(db, c.iterationId),
    () => deleteCategory(db, category.id),
    () => updateCategory(db, category.id, { kind: 'overhead' }),
  ])
    await expect(op()).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('Buffer'),
    });
  await updateCategory(db, category.id, { recordStatus: 'archived' });
});
it('falls back after the last Project disappears, recovers and cleans up orphan placements', async () => {
  const { trainId, projectId, piId } = saved;
  const { id: teamId } = await createTeam(db, { trainId, name: 'Fallback' });
  const add = () =>
    createFeature(db, {
      projectId,
      owningTeamId: teamId,
      piId,
      name: 'Transient',
      colorToken: 'sky',
    });
  const f = await add();
  const c = (await read()).buffers[0]!;
  const [buffer] = await db
    .insert(buffers)
    .values({
      trainId,
      teamId,
      holderMemberId: c.holder!.id,
      iterationId: c.iterationId,
      categoryId: c.categoryId,
      title: 'Existing',
      sizeSp: 3,
    })
    .returning();
  const current = () => readTeamPiBoard(db, { teamId, piId }, clock);
  const data = {
    teamId,
    piId,
    subjectType: 'buffer',
    subjectId: buffer!.id,
    view: 'stories',
    visualLaneKey: projectId,
    xPx: 100,
    yPx: 90,
  };
  const { placement } = await saveBoardPlacement(db, data, clock);
  await db
    .insert(boardPlacements)
    .values({ ...placement, subjectType: 'feature', subjectId: f.id, xPx: 0 });
  await deleteFeature(db, f.id);
  expect(
    await db.$count(boardPlacements, eq(boardPlacements.subjectId, f.id)),
  ).toBe(0);
  const fallback = await current();
  expect(fallback.lanes).toMatchObject([
    { laneKey: '__team_buffers__', projectId: null },
    { laneKey: '__external_dependencies__', isExternalDependenciesLane: true },
  ]);
  expect(fallback.sprints[0]).toMatchObject({ forecastSp: null, load: null });
  await saveBoardPlacement(
    db,
    { ...data, visualLaneKey: '__team_buffers__' },
    clock,
  );
  await updateBuffer(
    db,
    buffer!.id,
    { expectedMutationVersion: 1, title: 'Edited' },
    clock,
  );
  const next = await add();
  const [other] = await db
    .insert(buffers)
    .values({
      trainId,
      teamId,
      holderMemberId: c.holder!.id,
      iterationId: c.iterationId,
      categoryId: c.categoryId,
      title: 'Other',
      sizeSp: 2,
    })
    .returning();
  const recovered = async () =>
    (await current()).buffers.find((b) => b.id === buffer!.id)!.placement;
  const auto = await recovered();
  expect(auto).toMatchObject({ visualLaneKey: projectId, isAutoPlaced: true });
  await saveBoardPlacement(
    db,
    { ...data, subjectId: other!.id, yPx: 500 },
    clock,
  );
  expect(await recovered()).toEqual({ ...auto, isAutoPlaced: false });
  await deleteBuffer(db, other!.id, { expectedMutationVersion: 1 }, clock);
  expect(await recovered()).toEqual({ ...auto, isAutoPlaced: false });
  await deleteFeature(db, next.id);
  await deleteBuffer(db, buffer!.id, { expectedMutationVersion: 2 }, clock);
  expect((await current()).lanes.map((l) => l.laneKey)).toEqual([
    '__external_dependencies__',
  ]);
  await deleteTeam(db, teamId, { confirm: true });
  expect(
    await db.$count(boardInstances, eq(boardInstances.teamId, teamId)),
  ).toBe(0);
});
it('allows deletion of an empty PI and ART after a board was created', async () => {
  const { id: trainId } = await createTrain(db, { name: 'Temporary' });
  const { id: teamId } = await createTeam(db, { trainId, name: 'Temporary' });
  const { id: piId } = await createPi(db, {
    trainId,
    name: 'Empty',
    startDate: '2027-01-04',
    endDate: '2027-01-29',
  });
  await db
    .insert(boardInstances)
    .values({ trainId, teamId, piId, viewType: 'team_pi_stories' });
  await deletePi(db, piId);
  expect(await db.$count(boardInstances, eq(boardInstances.piId, piId))).toBe(
    0,
  );
  await deleteTeam(db, teamId);
  await deleteTrain(db, trainId);
});
it('invalidates positions after external edits, Backlog moves, Team transfer, Remove and Delete', async () => {
  const b = await read();
  const c = b.workItems.find(
    (row) =>
      row.sprintIndex === 1 &&
      !row.isClosed &&
      row.itemType === 'story' &&
      row.commitmentType === 'committed',
  )!;
  const count = () =>
    db.$count(boardPlacements, eq(boardPlacements.subjectId, c.id));
  const current = async () =>
    (await read()).workItems.find((row) => row.id === c.id)!;
  const place = async () => {
    const card = await current();
    await saveBoardPlacement(
      db,
      {
        ...scope,
        view: 'stories',
        subjectId: c.id,
        subjectType: 'work_item',
        visualLaneKey: card.projectId,
        xPx: card.placement.xPx,
        yPx: 670,
      },
      clock,
    );
    expect(await count()).toBe(1);
  };
  for (const patch of [
    { commitmentType: 'stretch' },
    { commitmentType: 'committed' },
    { sprintId: b.sprints[2]!.iterationId },
    {
      featureId: null,
      projectId: b.lanes.find((l) => l.projectId !== c.projectId)!.projectId,
    },
    { commitmentType: 'stretch' },
  ]) {
    await place();
    await updateWorkItem(db, c.id, patch, clock);
    expect(await count()).toBe(0);
  }
  await place();
  const later = await readTeamPiBoard(db, scope, { today: '2027-02-01' });
  expect(
    later.workItems.find((row) => row.id === c.id)!.placement,
  ).toMatchObject({ isAutoPlaced: false, yPx: 670 });
  await moveBacklogItem(
    db,
    {
      ...scope,
      workItemId: c.id,
      targetSprintId: c.sprintId,
      expectedMutationVersion: (await current()).mutationVersion,
      placement: { mode: 'end' },
    },
    clock,
  );
  expect(await count()).toBe(0);
  expect((await current()).commitmentType).toBe('committed');
  await place();
  const [target] = await db.select().from(teams).where(eq(teams.name, 'Heron'));
  await moveWorkItemTeam(
    db,
    c.id,
    {
      targetTrainId: saved.trainId,
      targetTeamId: target!.id,
      expectedMutationVersion: (await current()).mutationVersion,
    },
    clock,
  );
  expect(await count()).toBe(0);
  for (const [index, card] of b.workItems
    .filter((r) => r.id !== c.id && !r.isClosed && r.itemType === 'story')
    .slice(0, 2)
    .entries()) {
    const placements = () =>
      db.$count(boardPlacements, eq(boardPlacements.subjectId, card.id));
    expect(await placements()).toBe(1);
    if (index === 0)
      await removeWorkItem(
        db,
        card.id,
        { reason: 'Not needed anymore' },
        clock,
      );
    else await deleteWorkItem(db, card.id, {}, clock);
    expect(await placements()).toBe(0);
  }
});
