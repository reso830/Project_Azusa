import { expect, it } from 'vitest';
import * as board from '@/domain/pi-board';
const live = { isEnded: false },
  ended = { isEnded: true };
const sprints = [live, live];
it('commits trackers by majority, including ended Sprints, with earlier ties', () => {
  const tie = board.SPRINT_COL_WIDTH - board.CARD_WIDTH / 2;
  const last = board.SPRINT_COL_WIDTH - board.CARD_WIDTH;
  for (const [x, sprintIndex, xPx] of [
    [tie - 1, 0, last],
    [tie, 0, last],
    [tie + 1, 1, 0],
    [tie + 0.5, 1, 0],
    [-2, 0, 0],
    [9999, 1, last],
  ] as const) {
    const drop = { sprintIndex, xPx, isStretch: false };
    expect(board.classifyTrackerDrop(x, 2)).toEqual(drop);
    expect(
      board.classifyBoardDrop(x, [ended, ended], 'external_dependency'),
    ).toEqual(drop);
  }
  expect(board.classifyTrackerDrop(0, 0)).toBeNull();
  expect(board.classifyTrackerDrop(NaN, 2)).toBeNull();
});
it('isolates the external lane and grows its minimum for stacked trackers', () => {
  expect(board.computeLaneMinHeightPx([])).toBe(120);
  expect(board.computeLaneMinHeightPx([], 200)).toBe(200);
  expect(board.computeLaneMinHeightPx([{ yPx: 150 }], 200)).toBeGreaterThan(
    275,
  );
  for (const laneKey of ['project', board.TEAM_BUFFERS_LANE])
    expect(board.isBufferEligibleLane({ laneKey })).toBe(true);
  expect(
    board.isBufferEligibleLane({ laneKey: board.EXTERNAL_DEPENDENCIES_LANE }),
  ).toBe(false);
  expect(
    board.isBufferEligibleLane({
      laneKey: 'other',
      isExternalDependenciesLane: true,
    }),
  ).toBe(false);
});
it('rejects off-board writes but clamps pointer overshoots on both edges', () => {
  for (const subject of ['work_item', 'buffer'] as const) {
    for (const [index, relative, edge] of [
      [0, -1, 0],
      [1, 299, 298],
    ] as const) {
      const x = board.toBoardX(index, relative);
      expect(board.classifyBoardGeometryX(x, 2, subject)).toBeNull();
      expect(board.classifyBoardDrop(x, sprints, subject)).toEqual({
        sprintIndex: index,
        xPx: edge,
        isStretch: false,
      });
      expect(
        board.classifyBoardGeometryX(board.toBoardX(index, edge), 2, subject),
      ).toEqual({ sprintIndex: index, isStretch: false });
    }
    expect(board.classifyBoardDrop(Infinity, sprints, subject)).toBeNull();
  }
});
it('rounds zoomed pointer positions before classification and round-trips the submitted pixels', () => {
  for (const [x, stretch] of [
    [355.4, false],
    [355.6, true],
    [472.4, true],
    [472.6, false],
  ] as const) {
    const drop = board.classifyBoardDrop(x, sprints, 'work_item')!;
    expect(drop.isStretch).toBe(stretch);
    const saved = board.toBoardX(drop.sprintIndex, drop.xPx);
    expect(saved).toBe(Math.round(x));
    expect(board.classifyBoardGeometryX(saved, 2, 'work_item')).toEqual({
      sprintIndex: drop.sprintIndex,
      isStretch: stretch,
    });
  }
  expect(board.classifyBoardDrop(414.4, sprints, 'buffer')).toEqual({
    sprintIndex: 0,
    xPx: 414,
    isStretch: false,
  });
});
it('classifies both quarter boundaries inclusively, with majority outside and earlier Buffer ties', () => {
  for (const [fraction, index, stretch] of [
    [0.249, 0, false],
    [0.25, 0, true],
    [0.5, 0, true],
    [0.75, 0, true],
    [0.751, 1, false],
  ] as const) {
    const x = 530 - 232 * (1 - fraction);
    expect(board.classifyBoardGeometryX(x, 2, 'work_item')).toMatchObject({
      sprintIndex: index,
      isStretch: stretch,
    });
    expect(board.classifyBoardGeometryX(x, 2, 'buffer')).toMatchObject({
      sprintIndex: fraction > 0.5 ? 1 : 0,
      isStretch: false,
    });
  }
  expect(board.toColumnRelativeX(board.toBoardX(2, -20), 2)).toBe(-20);
});
it('normalizes disallowed fences for committed drops and rejects Ended majorities', () => {
  const drop = (x: number, columns = sprints, source = live) =>
    board.classifyBoardDrop(x, columns, 'work_item', source);
  expect(drop(414)).toMatchObject({ isStretch: true, xPx: 414 });
  expect(drop(450, [ended, live])).toMatchObject({
    sprintIndex: 1,
    isStretch: false,
    xPx: 0,
  });
  expect(drop(450, [live, ended])).toBeNull();
  expect(drop(380, [live, ended])).toMatchObject({
    xPx: 298,
    isStretch: false,
  });
  expect(drop(380, [ended, live])).toBeNull();
  expect(drop(414, sprints, ended)).toMatchObject({
    isStretch: false,
    xPx: 298,
  });
  expect(drop(1000)).toMatchObject({
    sprintIndex: 1,
    xPx: 298,
    isStretch: false,
  });
  expect(drop(0, [])).toBeNull();
});
it('preserves historical Stretch geometry but rejects stale project or commitment', () => {
  const p = { visualLaneKey: 'p', xPx: 414 };
  const item = {
    sprintIndex: 0,
    projectId: 'p',
    commitmentType: 'stretch' as const,
  };
  expect(board.isWorkItemPlacementValid(p, item, [ended, live])).toBe(true);
  expect(
    board.isWorkItemPlacementValid(p, { ...item, projectId: 'other' }, sprints),
  ).toBe(false);
  expect(
    board.isWorkItemPlacementValid(
      p,
      { ...item, commitmentType: 'committed' },
      sprints,
    ),
  ).toBe(false);
  expect(board.isWorkItemPlacementValid({ ...p, xPx: 18 }, item, [live])).toBe(
    true,
  );
});
it('avoids protrusions across columns and reserves blocked height', () => {
  const cards = board.autoPlaceCardsInLane(
    [
      { id: 'a', sprintIndex: 0, isStretch: true, isBlocked: true },
      { id: 'b', sprintIndex: 1, isStretch: true },
      { id: 'c', sprintIndex: 0 },
    ],
    2,
  );
  expect(cards.map((c) => c.xPx)).toEqual([414, 276, 18]);
  const min = board.computeLaneMinHeightPx(cards);
  expect(min).toBeGreaterThan(cards[0]!.yPx + 162);
  expect(board.computeEffectiveLaneHeightPx(120, min)).toBe(min);
  expect(board.computeEffectiveLaneHeightPx(500, min)).toBe(500);
  expect(board.clampLaneRelativeY(200, 162, 300)).toBe(138);
  expect(board.clampLaneRelativeY(-1, 126, 300)).toBe(0);
});
it('defaults Buffer titles and totals planned SP once', () => {
  expect(
    [
      'SW maintenance',
      'Feature development',
      'Enablers',
      'Technical debt',
      'Estimations',
      'Custom',
    ].map((name) => board.defaultBufferTitleForCategory({ name })),
  ).toEqual([
    'Bugfix buffer',
    'Feature buffer',
    'Enabler buffer',
    'Tech debt buffer',
    'Estimation buffer',
    'Custom buffer',
  ]);
  expect(
    board.computePlannedSpBreakdown(
      [
        { commitmentType: 'committed', sizeSp: 3 },
        { commitmentType: 'stretch', sizeSp: 5 },
        { commitmentType: 'committed', sizeSp: null },
        { commitmentType: 'stretch', sizeSp: 9, isRemoved: true },
      ],
      [
        { status: 'reserved', sizeSp: 2 },
        { status: 'released', sizeSp: 4 },
      ],
    ),
  ).toEqual({ committedBaseSp: 5, bufferSp: 2, stretchSp: 5, plannedSp: 10 });
});
it('uses unrounded bands and handles missing or zero forecasts', () => {
  const loads: [number, number | null][] = [
    [1, null],
    [0, 0],
    [1, 0],
    [423, 500],
    [85, 100],
    [115, 100],
    [577, 500],
    [120, 100],
    [0, 100],
  ];
  const issues = board.evaluateBoardPlanChecks(
    loads.map(([plannedSp, forecastSp], i) => ({
      iterationId: String(i),
      name: 'S',
      plannedSp,
      forecastSp,
    })),
  );
  expect(issues.map((i) => i.sprintIndex)).toEqual([2, 3, 6, 7, 8]);
  expect(issues[0]).toMatchObject({ loadPct: null, severity: 'overloaded' });
  expect(issues[1]?.message).toContain('84.6%');
  expect(issues[2]?.message).toContain('115.4%');
  expect(JSON.stringify(issues)).not.toMatch(/Infinity|NaN/);
});

const id = crypto.randomUUID();
it('reserves manually placed cards before filling the first free row', () => {
  const cards = board.autoPlaceCardsInLane(
    [
      { id: 'new', sprintIndex: 0 },
      {
        id: 'saved',
        sprintIndex: 0,
        isBlocked: true,
        placement: { xPx: 140, yPx: 16 },
      },
    ],
    1,
  );
  expect(cards[0]).toMatchObject({ xPx: 18, yPx: 200 });
  expect(cards[1]).toMatchObject({ xPx: 140, yPx: 16 });
});
const scope = { teamId: id, piId: id };
const position = { ...scope, xPx: 0, yPx: 0, visualLaneKey: id };
const version = { expectedMutationVersion: 1 };
it('allows fallback lane resizing only in Stories view', () => {
  const lane = { ...scope, laneKey: board.TEAM_BUFFERS_LANE, heightPx: 200 };
  for (const view of ['stories', 'features']) {
    expect(
      board.SaveLaneHeightSchema.safeParse({ ...lane, view }).success,
    ).toBe(view === 'stories');
    expect(
      board.SaveLaneHeightSchema.safeParse({ ...lane, view, laneKey: id })
        .success,
    ).toBe(true);
    expect(
      board.SaveLaneHeightSchema.safeParse({
        ...lane,
        view,
        laneKey: 'unknown',
      }).success,
    ).toBe(false);
  }
});
it('clears blank Buffer notes without clearing an omitted note', () => {
  const create = {
    ...scope,
    iterationId: id,
    categoryId: id,
    holderMemberId: id,
    sizeSp: 1,
    title: 'Test',
  };
  for (const note of ['', '  ', null]) {
    expect(board.CreateBufferSchema.parse({ ...create, note }).note).toBeNull();
    expect(
      board.UpdateBufferSchema.parse({ ...version, note }).note,
    ).toBeNull();
  }
  expect(
    board.UpdateBufferSchema.parse({ ...version, sizeSp: 2 }),
  ).not.toHaveProperty('note');
  expect(
    board.UpdateBufferSchema.parse({ ...version, note: ' text ' }).note,
  ).toBe('text');
});
it('accepts scoped queries, rejects invalid zones and client provenance', () => {
  expect(
    board.GetPiBoardQuerySchema.parse({ ...scope, tz: 'Asia/Manila' }).view,
  ).toBe('stories');
  for (const extra of [
    { tz: 'not-a-zone' },
    { today: '2026-12-19' },
    { actor: 'user' },
    { view: 'other' },
    { teamId: 'bad' },
  ])
    expect(
      board.GetPiBoardQuerySchema.safeParse({ ...scope, ...extra }).success,
    ).toBe(false);
});
it('restricts placement lanes, views, relative coordinates and heights', () => {
  const p = {
    ...position,
    subjectId: id,
    subjectType: 'work_item',
    view: 'stories',
  };
  for (const xPx of [-232, 0, 1000])
    expect(
      board.SaveBoardPlacementSchema.safeParse({ ...p, xPx }).success,
    ).toBe(true);
  for (const fields of [
    { xPx: -233 },
    { xPx: 1001 },
    { yPx: -1 },
    { view: 'features' },
    { visualLaneKey: board.TEAM_BUFFERS_LANE },
  ])
    expect(
      board.SaveBoardPlacementSchema.safeParse({ ...p, ...fields }).success,
    ).toBe(false);
  expect(
    board.SaveBoardPlacementSchema.safeParse({
      ...p,
      subjectType: 'buffer',
      visualLaneKey: board.TEAM_BUFFERS_LANE,
    }).success,
  ).toBe(true);
  expect(
    board.SaveBoardPlacementSchema.safeParse({
      ...p,
      subjectType: 'feature',
      view: 'features',
    }).success,
  ).toBe(true);
  for (const heightPx of [119, 120, 10000, 10001])
    expect(
      board.SaveLaneHeightSchema.safeParse({
        ...scope,
        laneKey: id,
        view: 'stories',
        heightPx,
      }).success,
    ).toBe(heightPx >= 120 && heightPx <= 10000);
});
it('validates board actions and permits initial work item version zero', () => {
  const drop = {
    ...scope,
    workItemId: id,
    targetSprintId: id,
    xPx: 414,
    yPx: 5,
    action: 'make_stretch',
    expectedMutationVersion: 0,
  };
  expect(board.DropBoardWorkItemSchema.safeParse(drop).success).toBe(true);
  for (const fields of [
    { expectedMutationVersion: -1 },
    { action: 'split' },
    { actor: 'a' },
    { xPx: 0.1 },
  ])
    expect(
      board.DropBoardWorkItemSchema.safeParse({ ...drop, ...fields }).success,
    ).toBe(false);
});
it('keeps Buffer moves separate from edits and requires valid version guards', () => {
  const create = {
    ...scope,
    iterationId: id,
    categoryId: id,
    holderMemberId: id,
    sizeSp: 8,
    title: ' Bugfix buffer ',
  };
  expect(board.CreateBufferSchema.parse(create).title).toBe('Bugfix buffer');
  for (const extra of [
    { sizeSp: 0 },
    { sizeSp: 1001 },
    { title: ' ' },
    { projectId: id },
    { note: 'a'.repeat(2001) },
  ])
    expect(
      board.CreateBufferSchema.safeParse({ ...create, ...extra }).success,
    ).toBe(false);
  expect(
    board.UpdateBufferSchema.safeParse({ ...version, note: null }).success,
  ).toBe(true);
  for (const patch of [
    version,
    { sizeSp: 3 },
    { ...version, sizeSp: 3, iterationId: id },
  ])
    expect(board.UpdateBufferSchema.safeParse(patch).success).toBe(false);
  const move = { ...position, targetIterationId: id };
  expect(board.MoveBufferSprintSchema.safeParse(move).success).toBe(false);
  expect(
    board.MoveBufferSprintSchema.safeParse({ ...move, ...version }).success,
  ).toBe(true);
  expect(
    board.DeleteBufferQuerySchema.parse({ expectedMutationVersion: '1' }),
  ).toEqual(version);
  for (const expectedMutationVersion of [undefined, 0, '1.2', '', true])
    expect(
      board.DeleteBufferQuerySchema.safeParse({ expectedMutationVersion })
        .success,
    ).toBe(false);
});
