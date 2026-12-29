import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getTeamPiCapacity } from '@/application/capacity/capacity-service';
import {
  createInternalDependency,
  updateInternalDependency,
} from '@/application/dependencies/dependency-service';
import {
  createExternalDependency,
  updateExternalDependency,
} from '@/application/dependencies/external-dependency-service';
import {
  deleteIteration,
  deletePi,
} from '@/application/organization/cadence-service';
import {
  createTeam,
  deleteTeam,
  deleteTrain,
} from '@/application/organization/organization-service';
import { createBuffer } from '@/application/pi-board/buffer-service';
import {
  addVoteComment,
  recordConfidenceVote,
} from '@/application/pi-brief/confidence-vote-service';
import {
  createPiObjective,
  deletePiObjective,
  updatePiObjective,
} from '@/application/pi-brief/objective-service';
import { getTeamPiBrief } from '@/application/pi-brief/pi-brief-read-service';
import {
  createTeamRisk,
  deleteTeamRisk,
  listRiskLinkCandidates,
  updateTeamRisk,
} from '@/application/pi-brief/risk-service';
import {
  closeWorkItem,
  removeWorkItem,
} from '@/application/work-items/work-item-lifecycle-service';
import { updateWorkItem } from '@/application/work-items/work-item-service';
import { computePiBriefRawCapacity } from '@/domain/capacity/raw';
import {
  categories,
  confidenceVotes,
  features,
  overheadDeductions,
  piObjectives,
  pis,
  plannedOvertime,
  riskKeyCounters,
  risks,
  teams,
  trains,
  voteComments,
  workItems,
} from '@/persistence/schema';
import {
  briefClock,
  createBriefFixture,
  type BriefFixture,
} from '../support/pi-brief-fixture';

const client = new PGlite();
const db = drizzle(client);
let f: BriefFixture;
beforeAll(async () => {
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  f = await createBriefFixture(db);
}, 60_000);
afterAll(() => client.close());

const rejected = (status: number) => expect.objectContaining({ status });
const read = (scope = f.scope) => getTeamPiBrief(db, scope, briefClock);
const raise = async (fields: object, scope = f.scope) =>
  (
    await createTeamRisk(
      db,
      { ...scope, title: 'A risk', ...fields },
      briefClock,
    )
  ).risk;
const editRisk = async (id: string, version: number, fields: object) =>
  (
    await updateTeamRisk(
      db,
      id,
      { expectedMutationVersion: version, ...fields },
      briefClock,
    )
  ).risk;
const riskNow = async (id: string, scope = f.scope) =>
  (await read(scope)).risks.items.find((risk) => risk.id === id)!;
const link = (targetType: string, { id }: { id: string }) => ({
  targetType,
  targetId: id,
});

describe('context', () => {
  it('rejects missing records and Teams and PIs of different ARTs', async () => {
    const other = await createBriefFixture(db);
    const missing = crypto.randomUUID();
    await expect(read({ ...f.scope, teamId: missing })).rejects.toEqual(
      rejected(404),
    );
    await expect(read({ ...f.scope, piId: missing })).rejects.toEqual(
      rejected(404),
    );
    const mixed = { ...f.scope, piId: other.pi.id };
    await expect(read(mixed)).rejects.toEqual(rejected(409));
    await expect(listRiskLinkCandidates(db, mixed)).rejects.toEqual(
      rejected(409),
    );
    await expect(raise({}, mixed)).rejects.toEqual(rejected(409));
    expect((await read()).context).toMatchObject({
      readOnly: false,
      teamMembers: [{ memberId: f.owner.id, fullName: 'Ben Cruz' }],
    });
  });
});

describe('PI objectives', () => {
  it('groups committed objectives first and sorts both groups by descending BV after edits', async () => {
    const { scope } = await createBriefFixture(db);
    const add = async (commitment: string, bvPlanned: number) =>
      (
        await createPiObjective(db, {
          ...scope,
          text: commitment + bvPlanned,
          commitment,
          bvPlanned,
        })
      ).objective.id;
    const low = await add('uncommitted', 3);
    const first = await add('committed', 4);
    const high = await add('uncommitted', 10);
    const second = await add('committed', 8);
    const order = async () =>
      (await read(scope)).objectives.items.map((o) => o.id);
    expect(await order()).toEqual([second, first, high, low]);
    await updatePiObjective(db, low, {
      expectedMutationVersion: 1,
      commitment: 'committed',
      bvPlanned: 7,
    });
    expect(await order()).toEqual([second, low, first, high]);
  });

  it('creates, edits and deletes objectives with zero, one or many Features', async () => {
    const one = await f.feature('Saved cards');
    const two = await f.feature('Autofill');
    const add = async (fields: object) =>
      (
        await createPiObjective(db, {
          ...f.scope,
          text: 'Objective',
          commitment: 'committed',
          bvPlanned: 8,
          ...fields,
        })
      ).objective;
    const plain = await add({ commitment: 'uncommitted', bvPlanned: 4 });
    const multi = await add({ featureIds: [one.id, two.id, one.id] });
    expect(plain.features).toEqual([]);
    expect(multi.features.map(({ id }) => id)).toEqual([one.id, two.id]);
    expect((await read()).objectives).toMatchObject({
      committedBvTotal: 8,
      uncommittedBvTotal: 4,
    });
    for (const bvPlanned of [0, 11, 1.5])
      await expect(add({ bvPlanned })).rejects.toEqual(rejected(400));

    const foreign = await f.feature('Other Team', f.otherTeam.id);
    const later = await f.feature('Next PI', f.team.id, f.nextPi.id);
    for (const { id } of [foreign, later]) {
      await expect(add({ featureIds: [id] })).rejects.toEqual(rejected(409));
      await expect(
        updatePiObjective(db, multi.id, {
          expectedMutationVersion: 1,
          featureIds: [id],
        }),
      ).rejects.toEqual(rejected(409));
    }
    expect((await read()).objectives.items).toHaveLength(2);

    const { objective: edited } = await updatePiObjective(db, multi.id, {
      expectedMutationVersion: 1,
      commitment: 'uncommitted',
    });
    expect(edited).toMatchObject({
      commitment: 'uncommitted',
      bvPlanned: 8,
      mutationVersion: 2,
    });
    expect(edited.features).toHaveLength(2);
    await expect(
      updatePiObjective(db, multi.id, {
        expectedMutationVersion: 1,
        text: 'Stale',
      }),
    ).rejects.toEqual(rejected(409));

    await updatePiObjective(db, multi.id, {
      expectedMutationVersion: 2,
      featureIds: [two.id],
    });
    const remove = (ids: string[], version = 3) =>
      deletePiObjective(db, multi.id, {
        confirmed: true,
        expectedMutationVersion: version,
        expectedLinkedFeatureIds: ids,
      });
    for (const attempt of [() => remove([one.id]), () => remove([two.id], 2)])
      await expect(attempt()).rejects.toMatchObject({
        status: 409,
        current: { currentLinkedFeatures: [{ id: two.id }] },
      });
    expect(await remove([two.id])).toEqual({ deletedId: multi.id });
    expect(await db.$count(features, eq(features.id, two.id))).toBe(1);
    expect((await read()).objectives.items.map(({ id }) => id)).toEqual([
      plain.id,
    ]);
  });
});

describe('confidence vote', () => {
  it('replaces the current tally, keeps history and comments, and stores no actor', async () => {
    const vote = (counts: number[]) =>
      recordConfidenceVote(db, {
        ...f.scope,
        counts: Object.fromEntries(counts.map((n, i) => [i + 1, n])),
      });
    expect((await read()).confidenceVote).toEqual({
      current: null,
      historyCount: 0,
      comments: [],
    });
    await addVoteComment(db, { ...f.scope, text: 'Before any tally' });
    await vote([1, 1, 1, 0, 0]);
    expect(await vote([0, 0, 2, 5, 1])).toMatchObject({
      tally: { voteCount: 8, average: 3.9 },
      historyCount: 1,
    });
    await addVoteComment(db, { ...f.scope, text: 'With a score', score: 4 });
    for (const counts of [
      [0, 0, 0, 0, 0],
      [-1, 1, 0, 0, 0],
      [0.5, 1, 0, 0, 0],
    ])
      await expect(vote(counts)).rejects.toEqual(rejected(400));
    await expect(
      addVoteComment(db, { ...f.scope, text: '  ' }),
    ).rejects.toEqual(rejected(400));
    expect((await read()).confidenceVote).toMatchObject({
      current: { counts: { 1: 0, 2: 0, 3: 2, 4: 5, 5: 1 } },
      historyCount: 1,
      comments: [
        { text: 'Before any tally', score: null },
        { text: 'With a score', score: 4 },
      ],
    });
    for (const table of ['confidence_votes', 'vote_comments']) {
      const { rows } = await client.query<object>(`SELECT * FROM ${table}`);
      expect(rows).toHaveLength(2);
      expect(Object.keys(rows[0]!).join()).not.toMatch(
        /created_by|updated_by|member|actor|author/,
      );
    }
  });
});

describe('Features and Capacity', () => {
  it.each([3, 5])('shows the actual Sprints of a %i-Sprint PI', async (n) => {
    const c = await createBriefFixture(db, { sprintCount: n });
    const planned = await c.feature('Planned');
    await c.feature('Unscheduled');
    const at = (index: number, fields: object = {}) =>
      c.work('Story ' + index, {
        featureId: planned.id,
        sprintId: c.sprints[index]!.id,
        sizeSp: 3,
        ...fields,
      });
    const first = await at(0);
    await at(1);
    await removeWorkItem(db, (await at(n - 1)).id, {
      reason: 'Not needed anymore',
    });
    await closeWorkItem(db, first.id, { force: true });
    const { features: card } = await read(c.scope);
    expect(card.sprints.map(({ kind }) => kind)).toEqual([
      ...Array.from({ length: n - 1 }, () => 'development'),
      'ip',
    ]);
    expect(card.items).toMatchObject([
      {
        name: 'Planned',
        rollupStatus: 'in_progress',
        totalSp: 6,
        spanStartIndex: 0,
        spanEndIndex: 1,
      },
      {
        name: 'Unscheduled',
        rollupStatus: 'not_started',
        totalSp: 0,
        spanStartIndex: null,
        spanEndIndex: null,
      },
    ]);
  });

  it('reconciles every Capacity view with the Capacity Planner', async () => {
    const c = await createBriefFixture(db, { fteFactor: 0.5 });
    const [sprint] = c.sprints;
    await c.work('Committed', { sprintId: sprint.id, sizeSp: 5 });
    await c.work('Stretch', {
      sprintId: sprint.id,
      sizeSp: 2,
      commitmentType: 'stretch',
      stretchReason: 'If time allows',
    });
    const debt = c.category('Technical debt');
    await c.work('Debt', {
      sprintId: sprint.id,
      sizeSp: 3,
      categoryId: debt,
    });
    await createBuffer(
      db,
      {
        ...c.scope,
        iterationId: sprint.id,
        categoryId: c.category('Feature development'),
        holderMemberId: c.owner.id,
        title: 'Reserve',
        sizeSp: 8,
      },
      briefClock,
    );
    await db
      .update(categories)
      .set({ recordStatus: 'archived' })
      .where(eq(categories.id, debt));
    await db
      .delete(overheadDeductions)
      .where(eq(overheadDeductions.teamId, c.team.id));
    const [overhead] = await db
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.trainId, c.train.id),
          eq(categories.kind, 'overhead'),
        ),
      );
    await db.insert(overheadDeductions).values({
      teamId: c.team.id,
      memberId: c.owner.id,
      iterationId: sprint.id,
      categoryId: overhead!.id,
      deductedHours: 8,
    });
    await db.insert(plannedOvertime).values({
      memberId: c.owner.id,
      date: '2027-01-05',
      durationMinutes: 120,
    });

    const { capacity } = await read(c.scope);
    const planner = await getTeamPiCapacity(db, c.scope, briefClock);
    expect(capacity.development).toMatchObject({
      plannedSp: 18,
      forecastSp: planner.kpi.piForecastSpDisplay,
    });
    expect(
      capacity.development.categories.reduce((sum, r) => sum + r.plannedSp, 0),
    ).toBe(18);
    expect(
      capacity.development.categories.filter((row) => row.isArchived),
    ).toMatchObject([{ categoryId: debt, plannedSp: 3, budgetSp: null }]);

    expect(capacity.raw).toEqual(computePiBriefRawCapacity(planner));
    // 30 weekdays at 0.5 FTE, plus two overtime hours.
    expect(capacity.raw).toMatchObject({
      mode: 'planned_utilization',
      grossFteDays: 15.25,
    });
    expect(
      capacity.raw.rows.find((row) => row.key === 'overhead:' + overhead!.id)
        ?.days,
    ).toBe(1);

    expect(capacity.sprints.velocitySummary).toEqual({
      value: 1,
      source: 'manual_seed',
      label: 'Manual seed',
    });
    expect(capacity.sprints.rows).toHaveLength(3);
    expect(capacity.sprints.rows[0]).toMatchObject({
      committedSp: 8,
      bufferSp: 8,
      nonStretchSp: 16,
      stretchSp: 2,
      plannedSp: 18,
      forecastSpDisplay: planner.iterations[0]!.forecastSpDisplay,
      loadPct: planner.iterations[0]!.load!.loadPct,
      band: planner.iterations[0]!.load!.band,
    });
  });

  it.each(['unset', 'zero'] as const)(
    'shows no load band when the forecast is %s',
    async (kind) => {
      const c = await createBriefFixture(db, {
        velocity: kind === 'unset' ? null : 1,
      });
      await c.work('Planned', { sprintId: c.sprints[0].id, sizeSp: 5 });
      if (kind === 'zero')
        await client.query(
          'DELETE FROM member_team_assignments WHERE team_id = $1',
          [c.team.id],
        );
      const { capacity } = await read(c.scope);
      const forecast = kind === 'unset' ? null : 0;
      const none = { band: 'none' };
      expect(capacity.development).toMatchObject({
        plannedSp: 5,
        forecastSp: forecast,
        utilizationPct: null,
        ...none,
      });
      expect(capacity.sprints.rows[0]).toMatchObject({
        plannedSp: 5,
        forecastSpDisplay: forecast,
        loadPct: null,
        ...none,
      });
      expect(capacity.raw).toMatchObject({
        mode: 'available_capacity',
        label: 'Available capacity',
        ...none,
      });
      const { grossFteDays, utilizationPct, rows } = capacity.raw;
      expect(utilizationPct).toBe(
        grossFteDays ? (rows[0]!.days * 100) / grossFteDays : null,
      );
    },
  );
});

describe('Dependencies', () => {
  it('lists cross-Team rows both ways and leaves out Removed items', async () => {
    const c = await createBriefFixture(db);
    const [first, second] = c.sprints;
    const feature = await c.feature('Feature');
    const inherited = await c.work('Inherits the PI', {
      featureId: feature.id,
    });
    const mine = await c.work('Mine', { sprintId: second.id });
    const nextPi = await c.work('Next PI', { sprintId: c.nextSprint.id });
    const theirs = await c.work(
      'Theirs',
      { sprintId: first.id },
      c.otherTeam.id,
    );
    const gone = await c.work('Gone', { sprintId: first.id }, c.otherTeam.id);
    for (const [from, to] of [
      [theirs, mine],
      [inherited, theirs],
      [gone, mine],
      [theirs, nextPi],
      [inherited, mine],
    ] as const)
      await createInternalDependency(db, {
        fromWorkItemId: from.id,
        toWorkItemId: to.id,
      });
    await removeWorkItem(db, gone.id, { reason: 'Not needed anymore' });
    const rows = async () => (await read(c.scope)).dependencies.items;
    expect(await rows()).toHaveLength(2);
    expect(await rows()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          direction: 'in',
          workItem: expect.objectContaining({ id: mine.id }),
          counterpartLabel: 'Bohol',
          statusLabel: 'On time',
          predecessorIsDone: false,
        }),
        expect.objectContaining({
          direction: 'out',
          workItem: expect.objectContaining({ id: inherited.id }),
        }),
      ]),
    );
    await closeWorkItem(db, theirs.id, { force: true });
    expect((await rows()).find((d) => d.direction === 'in')).toMatchObject({
      predecessorIsDone: true,
    });
  });

  it.each([
    [
      'a future date and a late Sprint',
      '2027-01-20',
      1,
      'late',
      'Late · Sprint 2',
    ],
    [
      'a past date and an on-time Sprint',
      '2027-01-04',
      0,
      'late',
      /^Late · Jan 4/,
    ],
    [
      'a past date and a late Sprint',
      '2027-01-04',
      1,
      'late',
      'Late · Sprint 2',
    ],
    ['an arrived record', '2027-01-04', 1, 'arrived', 'Arrived'],
  ] as const)(
    'resolves an incoming external with %s',
    async (_name, expectedDate, landing, statusKind, statusLabel) => {
      const c = await createBriefFixture(db);
      const today = { today: '2027-01-06' };
      const item = await c.work('Consumer', {
        sprintId: c.sprints[landing === 0 ? 1 : 0].id,
      });
      const { externalDependency } = await createExternalDependency(
        db,
        {
          trainId: c.train.id,
          piId: c.pi.id,
          title: 'Certificates',
          provider: 'Acquirer',
          expectedDate,
          landingSprintId: c.sprints[landing].id,
          workItemIds: [item.id],
        },
        today,
      );
      if (statusKind === 'arrived')
        await updateExternalDependency(
          db,
          externalDependency.id,
          {
            expectedMutationVersion: externalDependency.mutationVersion,
            status: 'arrived',
          },
          today,
        );
      const [row] = (await getTeamPiBrief(db, c.scope, today)).dependencies
        .items;
      expect(row).toMatchObject({
        kind: 'external',
        direction: 'in',
        statusKind,
        statusLabel:
          typeof statusLabel === 'string'
            ? statusLabel
            : expect.stringMatching(statusLabel),
      });
      if (expectedDate < today.today && landing === 1 && statusKind === 'late')
        expect(row!.statusTooltip).toMatch(/overdue.*Sprint 2.*Sprint 1/);
    },
  );
});

describe('Team risks', () => {
  it('needs only a title and never reuses a key', async () => {
    const c = await createBriefFixture(db);
    const first = await raise({}, c.scope);
    expect(first).toMatchObject({
      riskKey: 'R-01',
      roamStatus: 'unroamed',
      owner: null,
      links: [],
      outcome: null,
      history: [{ eventType: 'created', summary: 'Raised R-01' }],
    });
    const second = await raise({}, c.scope);
    await expect(
      deleteTeamRisk(db, second.id, {
        confirmed: true,
        expectedMutationVersion: 9,
      }),
    ).rejects.toEqual(rejected(409));
    await expect(
      deleteTeamRisk(db, second.id, { expectedMutationVersion: 1 }),
    ).rejects.toEqual(rejected(400));
    await deleteTeamRisk(db, second.id, {
      confirmed: true,
      expectedMutationVersion: 1,
    });
    expect((await raise({}, c.scope)).riskKey).toBe('R-03');
    await expect(raise({ title: ' ' }, c.scope)).rejects.toEqual(rejected(400));
  });

  it('validates the owner, the due target and new links', async () => {
    const c = await createBriefFixture(db);
    const other = await createBriefFixture(db);
    const [sprint] = c.sprints;
    const later = await c.work('Next PI', { sprintId: c.nextSprint.id });
    const foreign = await c.work(
      'Other Team',
      { sprintId: sprint.id },
      c.otherTeam.id,
    );
    for (const fields of [
      { ownerMemberId: c.outsider.id },
      { dueSprintId: c.nextSprint.id },
      { links: [link('work_item', later)] },
      { links: [link('work_item', foreign)] },
      { links: [link('feature', await other.feature('Elsewhere'))] },
      { links: [link('iteration', c.nextSprint)] },
    ]) {
      await expect(raise(fields, c.scope)).rejects.toEqual(rejected(409));
      const risk = await raise({}, c.scope);
      await expect(editRisk(risk.id, 1, fields)).rejects.toEqual(rejected(409));
    }
    const due = { dueSprintId: sprint.id, dueDate: '2027-01-08' };
    await expect(raise(due, c.scope)).rejects.toEqual(rejected(400));
    const risk = await raise({ dueSprintId: sprint.id }, c.scope);
    await expect(
      editRisk(risk.id, 1, { dueDate: due.dueDate }),
    ).rejects.toEqual(rejected(400));
    expect(
      await editRisk(risk.id, 1, { dueDate: due.dueDate, dueSprintId: null }),
    ).toMatchObject({ dueSprintId: null, dueDate: due.dueDate });
  });

  it('records each kind of change once and keeps the outcome independent of ROAM', async () => {
    const c = await createBriefFixture(db);
    const feature = await c.feature('Saved cards');
    let risk = await raise({}, c.scope);
    risk = await editRisk(risk.id, 1, { outcome: 'happened' });
    expect(risk).toMatchObject({ roamStatus: 'unroamed', outcome: 'happened' });
    risk = await editRisk(risk.id, 2, {
      title: 'Renamed',
      roamStatus: 'owned',
      ownerMemberId: c.owner.id,
      dueSprintId: c.sprints[1].id,
      planText: 'Check in weekly',
      outcome: null,
      links: [link('feature', feature)],
    });
    expect(risk).toMatchObject({
      mutationVersion: 3,
      dueSprintName: 'Sprint 2',
      owner: { memberId: c.owner.id },
      links: [{ keyLabel: feature.featureKey, titleLabel: 'Saved cards' }],
    });
    expect(
      risk.history
        .slice(0, 7)
        .map((e) => e.eventType)
        .sort(),
    ).toEqual([
      'details_updated',
      'due_changed',
      'links_changed',
      'outcome_changed',
      'owner_changed',
      'plan_changed',
      'roam_changed',
    ]);
    expect(risk.history.map((e) => e.summary)).toContain(
      'Changed ROAM status from Not ROAMed to Owned',
    );
    const count = risk.history.length;
    risk = await editRisk(risk.id, 3, { roamStatus: 'owned' });
    expect(risk.history).toHaveLength(count);
    await expect(
      editRisk(risk.id, 3, { roamStatus: 'accepted' }),
    ).rejects.toEqual(rejected(409));
  });

  it('drops a Work Item link when its PI changes, but not on a Sprint move or Removal', async () => {
    const c = await createBriefFixture(db);
    const item = await c.work('Linked', { sprintId: c.sprints[0].id });
    const { id } = await raise({ links: [link('work_item', item)] }, c.scope);
    const move = async (target: { id: string }) =>
      updateWorkItem(db, item.id, { sprintId: target.id }, briefClock);
    await move(c.sprints[1]);
    expect(await riskNow(id, c.scope)).toMatchObject({
      mutationVersion: 1,
      links: [{ targetId: item.id }],
    });
    await removeWorkItem(db, item.id, { reason: 'Not needed anymore' });
    const kept = await editRisk(id, 1, {
      planText: 'Still editable',
      links: [link('work_item', item)],
    });
    expect(kept.links).toMatchObject([{ isRemovedTarget: true }]);

    const moved = await c.work('Moves', { sprintId: c.sprints[0].id });
    const other = await raise({ links: [link('work_item', moved)] }, c.scope);
    await updateWorkItem(
      db,
      moved.id,
      { sprintId: c.nextSprint.id },
      briefClock,
    );
    expect(await riskNow(other.id, c.scope)).toMatchObject({
      mutationVersion: 2,
      links: [],
    });
    expect((await riskNow(other.id, c.scope)).history[0]?.eventType).toBe(
      'links_changed',
    );
  });

  it('offers only linkable targets', async () => {
    const c = await createBriefFixture(db);
    const feature = await c.feature('Wallet');
    const item = await c.work('Wallet button', { featureId: feature.id });
    const gone = await c.work('Wallet gone', { featureId: feature.id });
    await removeWorkItem(db, gone.id, { reason: 'Not needed anymore' });
    const theirs = await c.work('Their API', {}, c.otherTeam.id);
    const { dependency } = await createInternalDependency(db, {
      fromWorkItemId: theirs.id,
      toWorkItemId: item.id,
      name: 'Wallet API',
    });
    const search = async (fields: object = {}) =>
      (
        await listRiskLinkCandidates(db, { ...c.scope, ...fields })
      ).candidates.map((row) => row.targetId);
    expect(await search()).toEqual([
      feature.id,
      item.id,
      dependency.id,
      ...c.sprints.map((sprint) => sprint.id),
    ]);
    expect(await search({ q: 'wallet' })).toHaveLength(3);
    expect(await search({ kind: 'dependencies' })).toEqual([dependency.id]);
    expect(await search({ kind: 'sprints', q: 'sprint 2' })).toEqual([
      c.sprints[1].id,
    ]);
    const { id } = await raise(
      { links: [link('internal_dependency', dependency)] },
      c.scope,
    );
    const elsewhere = await c.work('Elsewhere', {}, c.otherTeam.id);
    await updateInternalDependency(db, dependency.id, {
      expectedFromWorkItemId: theirs.id,
      expectedToWorkItemId: item.id,
      toWorkItemId: elsewhere.id,
    });
    expect((await riskNow(id, c.scope)).links).toEqual([]);
  });

  it('hides ART risks and refuses to edit them', async () => {
    const [art] = await db
      .insert(risks)
      .values({
        scopeType: 'art',
        trainId: f.train.id,
        piId: f.pi.id,
        riskKey: 'R-01',
        title: 'ART risk',
        createdBy: 'local:sm',
        updatedBy: 'local:sm',
      })
      .returning();
    expect(
      (await read()).risks.items.find((risk) => risk.id === art!.id),
    ).toBeUndefined();
    await expect(editRisk(art!.id, 1, { title: 'Mine' })).rejects.toEqual(
      rejected(404),
    );
    await expect(
      deleteTeamRisk(db, art!.id, {
        confirmed: true,
        expectedMutationVersion: 1,
      }),
    ).rejects.toEqual(rejected(404));
    await db.delete(risks).where(eq(risks.id, art!.id));
  });
});

describe('lifecycle guards', () => {
  it.each([
    ['ART', trains, 'train'],
    ['Team', teams, 'team'],
    ['PI', pis, 'pi'],
  ] as const)(
    'refuses every write once the %s is archived, but still reads',
    async (_name, table, key) => {
      const c = await createBriefFixture(db);
      const { objective } = await createPiObjective(db, {
        ...c.scope,
        text: 'Objective',
        commitment: 'committed',
        bvPlanned: 1,
      });
      const risk = await raise({}, c.scope);
      const archive = (recordStatus: 'active' | 'archived') =>
        db.update(table).set({ recordStatus }).where(eq(table.id, c[key].id));
      await archive('archived');
      const version = { expectedMutationVersion: 1 };
      for (const write of [
        () =>
          createPiObjective(db, {
            ...c.scope,
            text: 'Late',
            commitment: 'committed',
            bvPlanned: 1,
          }),
        () => updatePiObjective(db, objective.id, { ...version, text: 'Late' }),
        () =>
          deletePiObjective(db, objective.id, {
            ...version,
            confirmed: true,
            expectedLinkedFeatureIds: [],
          }),
        () =>
          recordConfidenceVote(db, {
            ...c.scope,
            counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
          }),
        () => addVoteComment(db, { ...c.scope, text: 'Late' }),
        () => raise({}, c.scope),
        () => editRisk(risk.id, 1, { title: 'Late' }),
        () => deleteTeamRisk(db, risk.id, { ...version, confirmed: true }),
      ])
        await expect(write()).rejects.toMatchObject({
          status: 409,
          message: expect.stringContaining('archived'),
        });
      const brief = await read(c.scope);
      expect(brief.context.readOnly).toBe(true);
      expect(brief.objectives.items).toHaveLength(1);
      expect(brief.risks.items).toHaveLength(1);
      expect(brief.confidenceVote.current).toBeNull();
      await archive('active');
      expect((await editRisk(risk.id, 1, { title: 'Back' })).title).toBe(
        'Back',
      );
    },
  );

  it('blocks deleting referenced parents and cascades unused key counters', async () => {
    const c = await createBriefFixture(db);
    const risk = await raise({ dueSprintId: c.sprints[0].id }, c.scope);
    await expect(deleteIteration(db, c.sprints[0].id)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('PI Brief'),
    });
    await editRisk(risk.id, 1, {
      dueSprintId: null,
      links: [link('iteration', c.sprints[0])],
    });
    await expect(deleteIteration(db, c.sprints[0].id)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('PI Brief'),
    });
    await editRisk(risk.id, 2, { links: [] });
    await deleteIteration(db, c.sprints[0].id);

    const team = await createTeam(db, { trainId: c.train.id, name: 'Siargao' });
    const scope = { teamId: team.id, piId: c.nextPi.id };
    for (const remove of [
      () => deleteTrain(db, c.train.id),
      () => deleteTeam(db, team.id, { confirm: true }),
      () => deletePi(db, c.nextPi.id, { confirm: true }),
    ]) {
      const blocker = await raise({}, scope);
      await expect(remove()).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining('PI Brief'),
      });
      await deleteTeamRisk(db, blocker.id, {
        confirmed: true,
        expectedMutationVersion: 1,
      });
    }
    const current = { teamId: team.id, piId: c.pi.id };
    await deleteTeamRisk(db, (await raise({}, current)).id, {
      confirmed: true,
      expectedMutationVersion: 1,
    });
    const counters = () =>
      db.$count(riskKeyCounters, eq(riskKeyCounters.teamId, team.id));
    expect(await counters()).toBe(2);
    await deleteIteration(db, c.nextSprint.id);
    await deletePi(db, c.nextPi.id, { confirm: true });
    expect(
      await db.$count(riskKeyCounters, eq(riskKeyCounters.piId, c.nextPi.id)),
    ).toBe(0);
    expect(await counters()).toBe(1);
    await deleteTeam(db, team.id, { confirm: true });
    expect(await counters()).toBe(0);
    for (const table of [piObjectives, confidenceVotes, voteComments])
      expect(await db.$count(table, eq(table.teamId, team.id))).toBe(0);
    expect(await db.$count(workItems, eq(workItems.teamId, team.id))).toBe(0);
  });
});
