import { describe, expect, it } from 'vitest';
import {
  BACKLOG_RANK_MAX_SAFE,
  BACKLOG_RANK_STEP,
  computeAgingFlag,
  computeAnchoredRank,
  computeMidpointRank,
  computeMissedTargetFlag,
  computeNextBottomRank,
  computeRebalancedRanks,
  computeRowFlags,
  GetBacklogQuerySchema,
  groupBacklogSections,
  MoveBacklogItemSchema,
  toLocalCalendarDate,
  type BacklogSourceItem,
} from '../../src/domain/backlog';
import { CANONICAL_WORKFLOW_STATES } from '../../src/domain/work-items/constants';

const teamId = '7b252a29-db98-4364-b895-0d7f09d2f052';
const piId = '6864c3f9-16ca-4660-99b9-9e1918c95f84';
const sprintId = 'bc47f81c-f947-45d2-a709-cf545c362d44';
const itemId = 'cf328213-fbe8-4d7c-9ac9-4c120b7c999f';
function fixtureState(slug: string) {
  const state = CANONICAL_WORKFLOW_STATES.find((entry) => entry.slug === slug);
  if (!state) throw new Error(`Missing fixture state: ${slug}`);
  return state;
}
const active = fixtureState('active');
const target = fixtureState('acceptance');
const closed = fixtureState('closed');
const workflowStateOrder = [active.id, target.id, closed.id];
const timeZone = 'Asia/Manila';
const createdAt = '2027-02-01T16:30:00Z';

function item(
  id: string,
  overrides: Partial<BacklogSourceItem> = {},
): BacklogSourceItem {
  return {
    id,
    workItemKey: 'WI-10',
    title: 'Saved card picker',
    itemType: 'story',
    teamId,
    piId,
    sprintId: null,
    backlogRank: BACKLOG_RANK_STEP,
    mutationVersion: 0,
    isRemoved: false,
    categoryKind: 'development',
    category: {
      id: 'category',
      name: 'Features',
      color: '#229922',
      semanticRole: 'feature',
    },
    commitmentType: 'committed',
    state: active,
    feature: null,
    owner: null,
    sizeSp: 3,
    isBlocked: false,
    blockedReason: null,
    createdAt,
    lastStateChangedAt: null,
    targetDate: '2027-02-04',
    targetStateId: target.id,
    workflowStateOrder,
    hasFeaturePiMismatch: false,
    ...overrides,
  };
}

const iterations = [
  {
    id: 'sprint-1',
    name: 'Sprint 1',
    startDate: '2027-02-01',
    endDate: '2027-02-05',
    piId,
    recordStatus: 'active',
    kind: 'development',
  },
  {
    id: 'sprint-2',
    name: 'Sprint 2',
    startDate: '2027-02-08',
    endDate: '2027-02-12',
    piId,
    recordStatus: 'active',
    kind: 'development',
  },
  {
    id: 'sprint-3',
    name: 'Sprint 3',
    startDate: '2027-02-15',
    endDate: '2027-02-19',
    piId,
    recordStatus: 'archived',
    kind: 'development',
  },
  {
    id: 'another-sprint',
    name: 'Another PI',
    startDate: '2027-03-01',
    endDate: '2027-03-05',
    piId: 'other-pi',
    recordStatus: 'active',
    kind: 'development',
  },
] as const;
const grouping = {
  teamId,
  piId,
  sprintOffsetWorkdays: 0,
  today: '2027-02-08',
  timeZone,
  iterations,
} as const;

describe('Backlog ranks', () => {
  it('allocates at either boundary and requests rebalance before gap or INT4 exhaustion', () => {
    expect(computeNextBottomRank(null)).toEqual({ rank: 1024 });
    expect(computeNextBottomRank(1024)).toEqual({ rank: 2048 });
    expect(computeNextBottomRank(BACKLOG_RANK_MAX_SAFE)).toEqual({
      rank: 2_147_483_647,
    });
    expect(computeNextBottomRank(BACKLOG_RANK_MAX_SAFE + 1)).toEqual({
      needsRebalance: true,
    });
    expect(computeMidpointRank(1024, 2048)).toEqual({ rank: 1536 });
    expect(computeMidpointRank(null, 1024)).toEqual({ rank: 512 });
    expect(computeMidpointRank(1024, null)).toEqual({ rank: 2048 });
    expect(computeMidpointRank(null, 1)).toEqual({ needsRebalance: true });
    expect(computeMidpointRank(1024, 1025)).toEqual({ needsRebalance: true });
    expect(computeMidpointRank(2_147_483_646, 2_147_483_648)).toEqual({
      needsRebalance: true,
    });
    expect(computeRebalancedRanks(['b', 'a', 'c'])).toEqual([
      { id: 'b', rank: 1024 },
      { id: 'a', rank: 2048 },
      { id: 'c', rank: 3072 },
    ]);
  });

  it('places against the real Team neighbors even if intermediate items are hidden', () => {
    const rows = [
      { id: 'c', backlogRank: 4096 },
      { id: 'a', backlogRank: 1024 },
      { id: 'hidden-1', backlogRank: 2048 },
      { id: 'hidden-2', backlogRank: 3072 },
    ];
    const anchor = { anchorItemId: 'a', expectedAnchorMutationVersion: 0 };
    expect(
      computeAnchoredRank(rows, 'c', { mode: 'after', ...anchor }),
    ).toEqual({ rank: 1536 });
    expect(
      computeAnchoredRank(rows, 'c', { mode: 'before', ...anchor }),
    ).toEqual({ rank: 512 });
    expect(
      computeAnchoredRank(rows, 'a', { mode: 'before', ...anchor }),
    ).toBeNull();
    expect(computeAnchoredRank(rows, 'c', { mode: 'end' })).toEqual({
      rank: 5120,
    });
  });
});

describe('Backlog flags', () => {
  it('uses elapsed calendar days in the selected timezone, including the date boundary', () => {
    expect(toLocalCalendarDate(createdAt, timeZone)).toBe('2027-02-02');
    expect(toLocalCalendarDate(createdAt, 'UTC')).toBe('2027-02-01');
    expect(
      computeAgingFlag(active, null, createdAt, '2027-02-04', timeZone),
    ).toBeNull();
    expect(
      computeAgingFlag(active, null, createdAt, '2027-02-04', 'UTC'),
    ).toMatchObject({ days: 3, severity: 'amber' });
    expect(
      computeAgingFlag(active, null, createdAt, '2027-02-05', timeZone),
    ).toMatchObject({ days: 3, severity: 'amber' });
    expect(
      computeAgingFlag(active, null, createdAt, '2027-02-06', timeZone),
    ).toMatchObject({ days: 4, severity: 'amber' });
    expect(
      computeAgingFlag(active, null, createdAt, '2027-02-07', timeZone),
    ).toMatchObject({ days: 5, severity: 'red' });
    expect(
      computeAgingFlag(
        active,
        '2027-02-06T00:00Z',
        createdAt,
        '2027-02-07',
        timeZone,
      ),
    ).toBeNull();
    expect(
      computeAgingFlag(closed, null, createdAt, '2027-02-10', timeZone),
    ).toBeNull();
  });

  it('flags a missed date only while the item is before its workflow target', () => {
    const date = '2027-02-04';
    expect(
      computeMissedTargetFlag(
        date,
        active,
        workflowStateOrder,
        target.id,
        date,
      ),
    ).toBeNull();
    expect(
      computeMissedTargetFlag(
        date,
        active,
        workflowStateOrder,
        target.id,
        '2027-02-06',
      ),
    ).toEqual({ targetDate: date, daysLate: 2 });
    expect(
      computeMissedTargetFlag(
        date,
        target,
        workflowStateOrder,
        target.id,
        '2027-02-06',
      ),
    ).toBeNull();
    expect(
      computeMissedTargetFlag(
        date,
        closed,
        workflowStateOrder,
        target.id,
        '2027-02-06',
      ),
    ).toBeNull();
    expect(
      computeMissedTargetFlag(
        date,
        active,
        workflowStateOrder,
        'missing',
        '2027-02-06',
      ),
    ).toBeNull();
  });

  it.each([
    'ended_sprint',
    'current_sprint',
    'upcoming_sprint',
    'backlog',
  ] as const)(
    'keeps Blocked in %s and limits date flags to Ended and Current Sprints',
    (kind) => {
      const flags = computeRowFlags(
        {
          ...item(itemId),
          state: active,
          isBlocked: true,
          blockedReason: 'Waiting on QA',
        },
        kind,
        '2027-02-07',
        timeZone,
      );
      expect(flags).toMatchObject({
        isBlocked: true,
        blockedReason: 'Waiting on QA',
      });
      const showDates = kind === 'ended_sprint' || kind === 'current_sprint';
      expect(Boolean(flags.aging)).toBe(showDates);
      expect(Boolean(flags.missedTarget)).toBe(showDates);
    },
  );
});

describe('Backlog sections', () => {
  it('keeps an Ended Sprint with unfinished items visible before filtering and counts its Closed items', () => {
    const open = item('open', {
      sprintId: 'sprint-1',
      sizeSp: null,
      isBlocked: true,
    });
    const finished = item('closed', { sprintId: 'sprint-1', state: closed });
    const { sections } = groupBacklogSections({
      ...grouping,
      items: [open, finished, open],
      filters: { stateId: closed.id },
    });
    expect(sections.map(({ kind }) => kind)).toEqual([
      'ended_sprint',
      'current_sprint',
      'backlog',
    ]);
    expect(sections[0]).toMatchObject({
      acceptsIncomingMoves: false,
      totalCount: 2,
      totalSp: 3,
      filteredCount: 1,
      filteredSp: 3,
      flags: { blockedCount: 1, missedTargetCount: 1, agingCount: 1 },
      items: [{ id: 'closed' }],
    });
    expect(
      groupBacklogSections({ ...grouping, items: [finished] }).sections.map(
        ({ kind }) => kind,
      ),
    ).toEqual(['current_sprint', 'backlog']);
  });

  it.each([
    ['2027-02-06', 0, ['ended_sprint', 'upcoming_sprint', 'backlog']],
    ['2027-02-08', 1, ['current_sprint', 'upcoming_sprint', 'backlog']],
    ['2027-02-05', -1, ['ended_sprint', 'current_sprint', 'backlog']],
    ['2027-01-01', 0, ['upcoming_sprint', 'upcoming_sprint', 'backlog']],
    ['2027-04-01', 0, ['ended_sprint', 'backlog']],
  ] as const)(
    'groups the selected PI on %s with Team offset %s',
    (today, sprintOffsetWorkdays, expected) => {
      const { sections } = groupBacklogSections({
        ...grouping,
        today,
        sprintOffsetWorkdays,
        items: [item('open', { sprintId: 'sprint-1' })],
      });
      expect(sections.map(({ kind }) => kind)).toEqual(expected);
    },
  );

  it('scopes Backlog by Team and PI and excludes removed, archived-Sprint, and Overhead items', () => {
    const items = [
      item('selected'),
      item('unscheduled', { piId: null }),
      item('other-pi', { piId: 'other-pi' }),
      item('other-team', { teamId: 'other-team' }),
      item('removed', { state: null, isRemoved: true }),
      item('overhead', { categoryKind: 'overhead' }),
      item('archived', { sprintId: 'sprint-3' }),
    ];
    expect(
      groupBacklogSections({ ...grouping, items })
        .sections.at(-1)
        ?.items.map(({ id }) => id),
    ).toEqual(['selected', 'unscheduled']);
    const { sections } = groupBacklogSections({
      ...grouping,
      piId: null,
      items,
    });
    expect(sections.map(({ kind }) => kind)).toEqual(['backlog']);
    expect(sections[0]?.items.map(({ id }) => id)).toEqual(['unscheduled']);
  });

  it('combines filters against complete totals, including hidden State on Upcoming and Backlog rows', () => {
    const bug = {
      title: 'Card declined',
      workItemKey: 'WI-42',
      itemType: 'bug',
      isBlocked: true,
      feature: {
        id: 'feature',
        featureKey: 'F-1',
        name: 'Cards',
        color: '#222222',
        piId,
      },
      owner: {
        id: 'owner',
        fullName: 'Owner',
        initials: 'O',
        avatarColor: '#222222',
      },
    } as const;
    const { sections, hasActiveFilters } = groupBacklogSections({
      ...grouping,
      today: '2027-02-06',
      items: [
        item('upcoming-match', { ...bug, sprintId: 'sprint-2' }),
        item('backlog-match', bug),
        item('no-match', {
          ...bug,
          state: closed,
          sprintId: 'sprint-2',
          sizeSp: 8,
        }),
      ],
      filters: {
        search: ' wi-42 ',
        type: 'bug',
        ownerId: 'owner',
        featureId: 'feature',
        stateId: active.id,
        blockedOnly: true,
      },
    });
    expect(hasActiveFilters).toBe(true);
    expect(sections[0]).toMatchObject({
      totalCount: 2,
      totalSp: 11,
      filteredCount: 1,
      filteredSp: 3,
      flags: { blockedCount: 2 },
      items: [{ id: 'upcoming-match' }],
    });
    expect(sections[1]).toMatchObject({
      filteredCount: 1,
      items: [{ id: 'backlog-match' }],
    });
    expect(
      groupBacklogSections({
        ...grouping,
        items: [item('none'), item('assigned', bug)],
        filters: { search: 'PICKER', featureId: 'none', ownerId: 'unassigned' },
      })
        .sections.at(-1)
        ?.items.map(({ id }) => id),
    ).toEqual(['none']);
  });

  it('puts authoritative carry-over first and preserves rank order within each group', () => {
    const carryOver = {
      isCarriedOver: true,
      carriedOverFromSprintId: 'sprint-1',
      carriedOverFromSprintName: 'Sprint 1',
    };
    const rows = [
      item('first-rank', { sprintId: 'sprint-2', backlogRank: 1024 }),
      item('last-carry-over', {
        sprintId: 'sprint-2',
        carryOver,
        backlogRank: 4096,
      }),
      item('first-carry-over', {
        sprintId: 'sprint-2',
        carryOver,
        backlogRank: 3072,
      }),
    ];
    const { sections } = groupBacklogSections({ ...grouping, items: rows });
    expect(sections[0]?.items.map(({ id }) => id)).toEqual([
      'first-carry-over',
      'last-carry-over',
      'first-rank',
    ]);
    expect(sections[0]?.items.at(-1)?.carryOver.isCarriedOver).toBe(false);
    expect(rows.map(({ backlogRank }) => backlogRank)).toEqual([
      1024, 4096, 3072,
    ]);
  });
});

describe('Backlog API schemas', () => {
  it('parses the query options and rejects invalid or unrecognized input', () => {
    expect(
      GetBacklogQuerySchema.parse({
        teamId,
        piId,
        tz: timeZone,
        type: 'bug',
        featureId: 'none',
        ownerId: 'unassigned',
        blockedOnly: 'false',
      }),
    ).toMatchObject({
      teamId,
      piId,
      tz: timeZone,
      type: 'bug',
      featureId: 'none',
      ownerId: 'unassigned',
      blockedOnly: false,
    });
    for (const overrides of [
      { tz: 'Mars/Olympus' },
      { tz: '+08:00' },
      { today: '2027-02-08' },
      { teamId: 'invalid' },
      { type: 'task' },
      { blockedOnly: '1' },
    ]) {
      expect(
        GetBacklogQuerySchema.safeParse({ teamId, ...overrides }).success,
      ).toBe(false);
    }
  });

  it('accepts anchored and bottom placements with strictly versioned anchors', () => {
    const move = {
      teamId,
      workItemId: itemId,
      targetSprintId: sprintId,
      expectedMutationVersion: 0,
    };
    expect(
      MoveBacklogItemSchema.safeParse({
        ...move,
        piId: null,
        placement: { mode: 'end' },
      }).success,
    ).toBe(true);
    expect(
      MoveBacklogItemSchema.safeParse({
        ...move,
        targetSprintId: null,
        placement: {
          mode: 'after',
          anchorItemId: piId,
          expectedAnchorMutationVersion: 0,
        },
      }).success,
    ).toBe(true);
    for (const overrides of [
      { placement: { mode: 'before', anchorItemId: piId } },
      {
        placement: {
          mode: 'before',
          anchorItemId: itemId,
          expectedAnchorMutationVersion: 0,
        },
      },
      {
        placement: {
          mode: 'after',
          anchorItemId: piId,
          expectedAnchorMutationVersion: -1,
        },
      },
      { placement: { mode: 'end', unexpected: true } },
      { expectedMutationVersion: -1 },
      { targetSprintId: undefined },
      { today: '2027-02-08' },
    ]) {
      expect(
        MoveBacklogItemSchema.safeParse({
          ...move,
          placement: { mode: 'end' },
          ...overrides,
        }).success,
      ).toBe(false);
    }
  });
});
