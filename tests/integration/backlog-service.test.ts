import { asc, eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  readTeamBacklog,
  moveBacklogItem,
} from '@/application/backlog/backlog-service';
import { resolveOperatorToday } from '@/application/backlog/sprint-change';
import {
  createWorkItem,
  updateWorkItem,
} from '@/application/work-items/work-item-service';
import { getWorkItemDraftOptions } from '@/application/work-items/work-item-read-service';
import {
  closeWorkItem,
  removeWorkItem,
  moveWorkItemTeam,
  deleteWorkItem,
} from '@/application/work-items/work-item-lifecycle-service';
import { setLocalOperator } from '@/application/preferences/preferences-service';
import {
  iterations,
  teams,
  workItems,
  workItemHistoryEvents,
  workItemStateChanges,
} from '@/persistence/schema';
import {
  lockItemWithTeamLock,
  type WorkItemOptions,
} from '@/application/work-items/work-item-store';
import type { WorkItemDetail } from '@/domain/work-items';
import {
  workItemFixture,
  workItemToday as today,
} from '../support/work-item-fixture';

let f: Awaited<ReturnType<typeof workItemFixture>>;
beforeEach(async () => {
  f = await workItemFixture();
}, 30_000);
afterEach(async () => {
  vi.useRealTimers();
  await f.client.close();
});

function create(fields = {}) {
  return createWorkItem(f.db, { ...f.storyInput, ...fields }, today);
}
function move(
  item: WorkItemDetail,
  targetSprintId: string | null,
  placement: object = { mode: 'end' },
  options: WorkItemOptions = today,
  piId: string | null = f.pi,
) {
  return moveBacklogItem(
    f.db,
    {
      workItemId: item.id,
      teamId: item.teamId,
      piId,
      expectedMutationVersion: item.mutationVersion,
      targetSprintId,
      placement,
    },
    options,
  );
}
function row(id: string) {
  return f.db
    .select()
    .from(workItems)
    .where(eq(workItems.id, id))
    .then(([record]) => record!);
}
function history(id: string) {
  return f.db
    .select()
    .from(workItemHistoryEvents)
    .where(eq(workItemHistoryEvents.workItemId, id));
}
async function extraSprint(
  piId = f.pi,
  startDate = '2027-02-01',
  endDate = '2027-02-12',
) {
  const [sprint] = await f.db
    .insert(iterations)
    .values({ piId, name: 'Next Sprint', startDate, endDate })
    .returning();
  return sprint!.id;
}
const conflict = { status: 409 };

it('groups Ended, Current, Upcoming and Backlog with complete totals and non-destructive filters', async () => {
  const next = await extraSprint();
  const open = await create({
    sprintId: f.sprint,
    sizeSp: 5,
    isBlocked: true,
    blockedReason: 'Waiting',
    targetDate: '2027-01-21',
  });
  const closed = await create({ sprintId: f.sprint, sizeSp: 3 });
  await closeWorkItem(f.db, closed.id, { force: true }, today);
  const upcoming = await create({ sprintId: next, sizeSp: 2 });
  const planned = await create({ piId: f.pi, sizeSp: 1 });
  const unplanned = await create();
  const other = await create({ piId: f.nextPi });
  const removed = await create();
  await removeWorkItem(
    f.db,
    removed.id,
    { reason: 'Not needed anymore' },
    today,
  );
  await f.db
    .update(teams)
    .set({ sprintOffsetWorkdays: 1 })
    .where(eq(teams.id, f.team));
  await f.db
    .update(workItemStateChanges)
    .set({ changedAt: new Date('2027-01-20T03:00:00Z') })
    .where(eq(workItemStateChanges.workItemId, open.id));
  const scope = { teamId: f.team, piId: f.pi };
  const view = await readTeamBacklog(f.db, scope, { today: '2027-02-01' });
  expect(view.sections.map(({ kind }) => kind)).toEqual([
    'current_sprint',
    'upcoming_sprint',
    'backlog',
  ]);
  const ended = await readTeamBacklog(f.db, scope, { today: '2027-02-02' });
  expect(ended.sections.map(({ kind }) => kind)).toEqual([
    'ended_sprint',
    'current_sprint',
    'backlog',
  ]);
  expect(ended.sections[0]).toMatchObject({
    totalCount: 2,
    totalSp: 8,
    acceptsIncomingMoves: false,
    flags: { blockedCount: 1, missedTargetCount: 1, agingCount: 1 },
  });
  expect(ended.sections[0]?.items.map(({ id }) => id)).toEqual([
    open.id,
    closed.id,
  ]);
  expect(ended.sections[1]?.items.map(({ id }) => id)).toEqual([upcoming.id]);
  expect(ended.sections[2]?.items.map(({ id }) => id)).toEqual([
    planned.id,
    unplanned.id,
  ]);
  expect(
    ended.sections.flatMap(({ items }) => items).map(({ id }) => id),
  ).not.toContain(other.id);
  const filtered = await readTeamBacklog(
    f.db,
    { ...scope, stateId: open.state!.id, blockedOnly: 'true' },
    { today: '2027-02-02' },
  );
  expect(filtered.sections[0]).toMatchObject({
    totalCount: 2,
    filteredCount: 1,
    filteredSp: 5,
  });
  expect(filtered.sections[1]?.filteredCount).toBe(0);
  await closeWorkItem(f.db, open.id, { force: true }, today);
  expect(
    (await readTeamBacklog(f.db, scope, { today: '2027-02-02' })).sections.map(
      ({ kind }) => kind,
    ),
  ).toEqual(['current_sprint', 'backlog']);
  expect(
    (
      await readTeamBacklog(f.db, { teamId: f.team }, today)
    ).sections[0]?.items.map(({ id }) => id),
  ).toEqual([unplanned.id]);
  await f.db
    .update(teams)
    .set({ sprintOffsetWorkdays: 0 })
    .where(eq(teams.id, f.team));
  const weekend = await readTeamBacklog(f.db, scope, { today: '2027-01-30' });
  expect(weekend.sections.map(({ kind }) => kind)).toEqual([
    'upcoming_sprint',
    'backlog',
  ]);
});

it('moves across PIs and Backlog while sharing the Stretch reset, audit and bottom rank with PATCH', async () => {
  const next = await extraSprint(f.nextPi, '2027-02-15', '2027-02-26');
  const item = await create({
    sprintId: f.sprint,
    featureId: f.feature,
    commitmentType: 'stretch',
    stretchReason: 'Risk',
    sizeSp: 5,
    ownerId: f.owner,
  });
  const sibling = await create();
  const before = (await history(item.id)).length;
  const moved = await move(item, next);
  expect(moved).toMatchObject({
    workItem: {
      id: item.id,
      sprintId: next,
      piId: f.nextPi,
      commitmentType: 'committed',
    },
    stretchWasReset: true,
    advisoryWarnings: [{ code: 'FEATURE_PI_MISMATCH' }],
  });
  expect(await row(item.id)).toMatchObject({
    stretchReason: null,
    ownerId: f.owner,
    sizeSp: 5,
  });
  expect(await history(item.id)).toHaveLength(before + 1);
  expect(
    (await history(item.id)).some(({ summary }) =>
      summary.includes('Stretch reset to Committed'),
    ),
  ).toBe(true);
  const stretched = await updateWorkItem(
    f.db,
    item.id,
    { commitmentType: 'stretch', stretchReason: 'Again' },
    today,
  );
  const unscheduled = await move(
    stretched,
    null,
    { mode: 'end' },
    today,
    f.nextPi,
  );
  expect(unscheduled.workItem).toMatchObject({
    sprintId: null,
    piId: f.nextPi,
    commitmentType: 'committed',
  });
  const changed = await updateWorkItem(
    f.db,
    item.id,
    { sprintId: f.sprint, commitmentType: 'stretch', stretchReason: 'Ignore' },
    today,
  );
  expect(changed).toMatchObject({
    sprintId: f.sprint,
    piId: f.pi,
    commitmentType: 'committed',
    stretchReason: null,
  });
  expect((await row(item.id)).backlogRank).toBeGreaterThan(
    (await row(sibling.id)).backlogRank,
  );
  const stretch = await updateWorkItem(
    f.db,
    item.id,
    { commitmentType: 'stretch', stretchReason: 'Keep' },
    today,
  );
  const rank = (await row(item.id)).backlogRank;
  const same = await updateWorkItem(
    f.db,
    item.id,
    { sprintId: f.sprint },
    today,
  );
  expect(same.commitmentType).toBe(stretch.commitmentType);
  expect((await row(item.id)).backlogRank).toBe(rank);
  await expect(
    updateWorkItem(f.db, item.id, { sprintId: next, piId: f.pi }, today),
  ).rejects.toMatchObject({ status: 400 });
  expect(
    await updateWorkItem(
      f.db,
      item.id,
      { sprintId: null, piId: f.nextPi },
      today,
    ),
  ).toMatchObject({
    sprintId: null,
    piId: f.nextPi,
    commitmentType: 'committed',
  });
});

it('enforces ended and Team-started guards, including transfers, while leaving rank-only reorder available', async () => {
  const next = await extraSprint();
  const item = await create({
    sprintId: f.sprint,
    commitmentType: 'stretch',
    stretchReason: 'Risk',
    sizeSp: 5,
    ownerId: f.owner,
  });
  const sibling = await create({ sprintId: f.sprint });
  const unscheduled = await create();
  const otherTeam = await create({ sprintId: f.sprint, teamId: f.nextTeam });
  const later = { today: '2027-01-30' };
  await expect(
    createWorkItem(f.db, { ...f.storyInput, sprintId: f.sprint }, later),
  ).rejects.toMatchObject(conflict);
  await expect(
    updateWorkItem(f.db, unscheduled.id, { sprintId: f.sprint }, later),
  ).rejects.toMatchObject(conflict);
  await expect(
    move(unscheduled, f.sprint, { mode: 'end' }, later),
  ).rejects.toMatchObject(conflict);
  const edited = await updateWorkItem(
    f.db,
    item.id,
    { title: 'Still editable' },
    later,
  );
  expect(edited.pickerOptions.sprints.map(({ id }) => id)).toContain(f.sprint);
  expect(
    (await getWorkItemDraftOptions(f.db, f.team, later)).sprints.map(
      ({ id }) => id,
    ),
  ).not.toContain(f.sprint);
  const options = {
    ...later,
    isSprintStarted: (_tx: unknown, teamId: string, sprintId: string) =>
      teamId === f.team && sprintId === f.sprint,
  };
  const reordered = await move(
    edited,
    f.sprint,
    {
      mode: 'after',
      anchorItemId: sibling.id,
      expectedAnchorMutationVersion: sibling.mutationVersion,
    },
    options,
  );
  expect(reordered.workItem.commitmentType).toBe('stretch');
  expect(await row(item.id)).toMatchObject({
    sizeSp: 5,
    ownerId: f.owner,
    stateId: edited.state?.id,
    stretchReason: 'Risk',
  });
  await expect(
    move(
      { ...edited, mutationVersion: reordered.workItem.mutationVersion },
      next,
      { mode: 'end' },
      options,
    ),
  ).rejects.toMatchObject(conflict);
  const input = {
    targetTrainId: f.art,
    targetTeamId: f.nextTeam,
    expectedMutationVersion: reordered.workItem.mutationVersion,
  };
  await expect(
    moveWorkItemTeam(f.db, item.id, input, options),
  ).rejects.toMatchObject(conflict);
  expect(
    (await move(otherTeam, next, { mode: 'end' }, options)).workItem.sprintId,
  ).toBe(next);
  expect(await moveWorkItemTeam(f.db, item.id, input, later)).toMatchObject({
    sprintId: null,
    piId: null,
    commitmentType: 'committed',
    stretchReason: null,
  });
  expect(
    (await history(item.id)).some(({ summary }) =>
      summary.includes('Stretch reset to Committed'),
    ),
  ).toBe(true);
  const closed = await create({ sprintId: f.sprint });
  const result = await closeWorkItem(f.db, closed.id, { force: true }, today);
  if (!result.workItem) throw Error('Expected Closed work item');
  await expect(move(result.workItem, next)).rejects.toMatchObject(conflict);
  expect(
    await move(result.workItem, f.sprint, { mode: 'end' }, later),
  ).toMatchObject({ workItem: { sprintId: f.sprint } });
});

it('validates scoped and stale anchors, serializes overlapping moves and rebalances without touching unrelated audit fields', async () => {
  const a = await create();
  const hidden = await create();
  const b = await create();
  const assigned = await create({ piId: f.pi });
  const anchor = {
    mode: 'after',
    anchorItemId: a.id,
    expectedAnchorMutationVersion: a.mutationVersion,
  };
  await expect(
    move(b, null, { ...anchor, anchorItemId: assigned.id }, today, null),
  ).rejects.toMatchObject(conflict);
  await f.db
    .update(workItems)
    .set({ backlogRank: 1025 })
    .where(eq(workItems.id, hidden.id));
  const untouched = await row(hidden.id);
  const result = await move(b, null, anchor);
  expect(result.workItem.backlogRank).toBe(1536);
  expect(await row(hidden.id)).toMatchObject({
    mutationVersion: untouched.mutationVersion,
    updatedAt: untouched.updatedAt,
  });
  await expect(move(b, null, anchor)).rejects.toMatchObject(conflict);
  const updated = await updateWorkItem(
    f.db,
    a.id,
    { title: 'Changed anchor' },
    today,
  );
  await expect(move(hidden, null, anchor)).rejects.toMatchObject(conflict);
  const outcomes = await Promise.allSettled([
    move(updated, null, {
      mode: 'after',
      anchorItemId: hidden.id,
      expectedAnchorMutationVersion: hidden.mutationVersion,
    }),
    move(hidden, null, {
      mode: 'before',
      anchorItemId: updated.id,
      expectedAnchorMutationVersion: updated.mutationVersion,
    }),
  ]);
  expect(outcomes.map(({ status }) => status).sort()).toEqual([
    'fulfilled',
    'rejected',
  ]);
  await deleteWorkItem(f.db, assigned.id, {}, today);
  await expect(
    move({ ...b, mutationVersion: result.workItem.mutationVersion }, null, {
      ...anchor,
      anchorItemId: assigned.id,
    }),
  ).rejects.toMatchObject({ status: 404 });
  const ranks = await f.db
    .select({ rank: workItems.backlogRank })
    .from(workItems)
    .where(eq(workItems.teamId, f.team))
    .orderBy(asc(workItems.backlogRank));
  expect(new Set(ranks.map(({ rank }) => rank)).size).toBe(ranks.length);
});

it('uses server-derived home timezone ahead of browser fallback at midnight', async () => {
  vi.setSystemTime(new Date('2027-01-29T18:00:00Z'));
  await setLocalOperator(f.db, {
    memberId: f.owner,
    detectedTimeZone: 'Asia/Manila',
  });
  expect(
    await f.db.transaction((tx) => resolveOperatorToday(tx, 'America/Chicago')),
  ).toMatchObject({ today: '2027-01-30', timeZone: 'Asia/Manila' });
  await expect(
    createWorkItem(
      f.db,
      { ...f.storyInput, sprintId: f.sprint },
      { tz: 'America/Chicago' },
    ),
  ).rejects.toMatchObject(conflict);
});

it('preserves Team ranks through concurrent transfer and overflow rebalance, rejecting a stale Team discovery', async () => {
  const transfer = await create();
  const source = await create();
  const destination = await create({ teamId: f.nextTeam });
  await f.db
    .update(workItems)
    .set({ backlogRank: 2_147_483_647 })
    .where(eq(workItems.id, source.id));
  await f.db
    .update(workItems)
    .set({ backlogRank: 2_147_483_647 })
    .where(eq(workItems.id, destination.id));
  const destinationBefore = await row(destination.id);
  const [moved] = await Promise.all([
    moveWorkItemTeam(
      f.db,
      transfer.id,
      {
        targetTrainId: f.art,
        targetTeamId: f.nextTeam,
        expectedMutationVersion: transfer.mutationVersion,
      },
      today,
    ),
    move(source, null),
  ]);
  expect(moved.teamId).toBe(f.nextTeam);
  expect(await row(destination.id)).toEqual({
    ...destinationBefore,
    backlogRank: 1024,
  });
  expect([2048, 3072]).toContain((await row(source.id)).backlogRank);
  expect((await row(transfer.id)).backlogRank).toBe(2048);
  // Simulate a discovery read taken just before the transfer committed; subsequent row locks read the real database.
  await f.db.transaction(async (tx) => {
    const select = tx.select.bind(tx);
    const spy = vi
      .spyOn(tx, 'select')
      .mockImplementationOnce(
        () =>
          select({ teamId: sql<string>`${f.team}` }) as ReturnType<
            typeof tx.select
          >,
      );
    try {
      await expect(lockItemWithTeamLock(tx, transfer.id)).rejects.toMatchObject(
        conflict,
      );
    } finally {
      spy.mockRestore();
    }
  });
});
