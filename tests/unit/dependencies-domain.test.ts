import { it, expect } from 'vitest';
import { expectPureDomainImports } from '../support/domain-imports';
import * as dep from '@/domain/dependencies';
import { computeTeamIterationSchedule } from '@/domain/organization/cadence';
import { evaluateBoardPlanChecks } from '@/domain/pi-board/plan-checks';
import { CARD_WIDTH, SPRINT_COL_WIDTH } from '@/domain/pi-board/fence';
it('keeps dependency imports inside the domain and Zod', () => {
  expectPureDomainImports('src/domain/dependencies');
});
const edge = (fromWorkItemId: string, toWorkItemId: string) => ({
  id: fromWorkItemId + toWorkItemId,
  fromWorkItemId,
  toWorkItemId,
});
const edges = [
  edge('a', 'b'),
  edge('a', 'c'),
  edge('b', 'd'),
  edge('c', 'd'),
  edge('d', 'e'),
  edge('f', 'g'),
];
it('normalizes directions and checks the full persisted graph including removed intermediaries', () => {
  expect(dep.normalizeDirectedDependency('b', 'a', 'needs')).toEqual({
    fromWorkItemId: 'a',
    toWorkItemId: 'b',
  });
  expect(dep.normalizeDirectedDependency('a', 'b', 'needed_by')).toEqual({
    fromWorkItemId: 'a',
    toWorkItemId: 'b',
  });
  expect(dep.validateInternalDependency(edges, edge('a', 'a'))?.code).toBe(
    'self',
  );
  expect(dep.validateInternalDependency(edges, edge('a', 'b'))?.code).toBe(
    'duplicate',
  );
  expect(dep.detectDependencyCycle(edges, edge('b', 'a'))).toEqual([
    'a',
    'b',
    'a',
  ]);
  const retained = [edge('a', 'removed'), edge('removed', 'd')];
  expect(dep.validateInternalDependency(retained, edge('d', 'a'))).toEqual({
    code: 'cycle',
    path: ['a', 'removed', 'd', 'a'],
  });
  expect(dep.validateInternalDependency(edges, edge('e', 'f'))).toBeNull();
});
it('walks ancestors and descendants without siblings or disconnected chains', () => {
  expect(dep.getTransitiveChain('b', edges)).toEqual({
    nodeIds: new Set(['a', 'b', 'd', 'e']),
    edgeIds: new Set(['ab', 'bd', 'de']),
  });
  expect(dep.getTransitiveChain('d', edges).edgeIds).toEqual(
    new Set(['ab', 'ac', 'bd', 'cd', 'de']),
  );
  expect(dep.getTransitiveChain('z', edges).nodeIds).toEqual(new Set(['z']));
});
it('orders minimal waves by schedule then numeric key, ignoring inactive endpoints', () => {
  const nodes = ['f', 'a', 'b', 'c', 'd', 'e', 'g', 'h'].map((id, i) => ({
    id,
    workItemKey: 'WI-' + [10, 2, 4, 3, 5, 6, 7, 12][i],
    sprint: { scheduledStartDate: id === 'h' ? '2027-01-01' : '2027-02-01' },
  }));
  expect(
    dep.computeDeliveryFlowOrder(nodes, [...edges, edge('removed', 'f')]),
  ).toEqual([['h', 'a', 'f'], ['c', 'b', 'g'], ['d'], ['e']]);
  expect(() =>
    dep.computeDeliveryFlowOrder(nodes, [...edges, edge('e', 'a')]),
  ).toThrow();
});

const iteration = (id: string, startDate: string, endDate: string) => ({
  id,
  piId: 'pi',
  name: id,
  startDate,
  endDate,
  kind: 'development' as const,
});
const first = iteration('S1', '2027-02-01', '2027-02-12');
const second = iteration('S2', '2027-02-15', '2027-02-26');
const schedule = (it: typeof first, offset: -1 | 0 | 1 = 0) =>
  computeTeamIterationSchedule(it, 'team', offset);
const s1 = schedule(first),
  s2 = schedule(second);
const item = {
  id: 'a',
  workItemKey: 'WI-2',
  title: 'API',
  teamName: 'Alpha',
  teamId: 'team',
  trainId: 'art',
  projectId: 'project',
  featureId: 'feature',
  isRemoved: false,
  sprint: s1,
  sprintIndex: 0,
};
const ext = {
  id: 'ext',
  trainId: 'art',
  provider: 'Bank',
  title: 'Keys',
  status: 'upcoming' as const,
  landingSprint: s2,
};
it('classifies scope, including unassigned Features and cross-ART precedence', () => {
  expect(dep.formatDependencyDisplayName(null, 'WI-2', 'API')).toBe('WI-2 API');
  expect(dep.formatDependencyDisplayName(' Custom ', 'WI-2', 'API')).toBe(
    'Custom',
  );
  for (const [change, scope] of [
    [{}, 'same_feature'],
    [{ featureId: null }, 'cross_feature'],
    [{ projectId: 'p', featureId: null }, 'cross_project'],
    [{ teamId: 'b' }, 'cross_team'],
    [{ teamId: 'b', trainId: 'x' }, 'cross_art'],
  ] as const) {
    expect(dep.classifyInternalDependency(item, { ...item, ...change })).toBe(
      scope,
    );
  }
  const unassigned = { ...item, featureId: null };
  expect(dep.classifyInternalDependency(unassigned, unassigned)).toBe(
    'cross_feature',
  );
});
it('classifies only active edges touching the Feature and retains separate consumer timing', () => {
  const other = { ...item, featureId: 'elsewhere' };
  const removed = { ...item, isRemoved: true };
  for (const [from, to, expected] of [
    [item, item, 'internal'],
    [other, item, 'incoming'],
    [item, other, 'outgoing'],
    [other, other, null],
    [removed, item, null],
    [item, removed, null],
  ] as const) {
    expect(dep.classifyFeatureDependency('feature', { from, to })).toBe(
      expected,
    );
  }
  const children = [
    item,
    {
      ...item,
      id: 'b',
      sprint: schedule(iteration('S3', '2027-03-01', '2027-03-12')),
    },
    removed,
    other,
  ];
  expect(
    children
      .filter(
        (consumingWorkItem) =>
          dep.classifyFeatureDependency('feature', { consumingWorkItem }) ===
          'external',
      )
      .map((c) => dep.evaluateExternalSprintTiming(ext, c)),
  ).toEqual(['late', 'on_time']);
});
it('uses the assigned Sprint for Stretch and canonical order within an ART', () => {
  const stretch = { ...item, commitmentType: 'stretch' };
  const later = { ...item, sprint: s2 };
  expect(dep.evaluateInternalDependencyTiming(stretch, later)).toBe('on_time');
  expect(dep.evaluateInternalDependencyTiming(later, item)).toBe('late');
  expect(
    dep.evaluateInternalDependencyTiming(item, {
      ...item,
      sprint: schedule(first, -1),
    }),
  ).toBe('same_sprint');
  expect(
    dep.evaluateInternalDependencyTiming({ ...item, sprint: null }, later),
  ).toBe('not_evaluable');
  expect(
    dep.evaluateInternalDependencyTiming(item, { ...item, sprint: null }),
  ).toBe('not_evaluable');
});
it.each([
  ['2027-02-12', 'on_time'],
  ['2027-02-15', 'same_sprint'],
  ['2027-02-26', 'same_sprint'],
  ['2027-03-01', 'late'],
])(
  'compares cross-ART delivery on %s inclusively',
  (scheduledEndDate, expected) => {
    expect(
      dep.evaluateInternalDependencyTiming(
        { ...item, sprint: { ...s1, scheduledEndDate } },
        { ...item, trainId: 'other', sprint: s2 },
      ),
    ).toBe(expected);
  },
);
it('keeps external provider dates canonical when a consumer moves to a shifted ART', () => {
  const moved = { ...item, trainId: 'foreign', sprint: s2 };
  const provider = { ...ext, landingSprint: schedule(second, -1) };
  expect(dep.evaluateExternalSprintTiming(provider, moved)).toBe('same_sprint');
  const shifted = { ...moved, sprint: schedule(second, -1) };
  expect(dep.evaluateExternalSprintTiming(provider, shifted)).toBe('late');
  expect(
    dep.evaluateExternalSprintTiming(provider, { ...shifted, trainId: 'art' }),
  ).toBe('same_sprint');
  expect(
    dep.evaluateExternalSprintTiming({ ...ext, landingSprint: null }, item),
  ).toBe('not_evaluable');
  expect(dep.evaluateExternalSprintTiming(ext, { ...item, sprint: null })).toBe(
    'not_evaluable',
  );
  expect(
    dep.evaluateExternalSprintTiming({ ...ext, status: 'arrived' }, item),
  ).toBe('arrived');
});
it('initializes only within a Sprint, including both boundaries', () => {
  for (const date of [null, '2027-01-31', '2027-02-13', '2027-03-01'])
    expect(dep.deriveInitialLandingSprintId(date, [first, second])).toBeNull();
  for (const date of [second.startDate, '2027-02-19', second.endDate])
    expect(dep.deriveInitialLandingSprintId(date, [first, second])).toBe('S2');
});
it('keeps calendar pills independent of Sprint timing and clears lateness on arrival', () => {
  const today = '2027-02-19';
  const pill = (
    expectedDate: string | null,
    status: 'upcoming' | 'arrived' = 'upcoming',
  ) => dep.evaluateExternalCalendarStatus({ expectedDate, status }, today);
  expect(pill(null)).toEqual({
    state: 'upcoming',
    tone: 'amber',
    label: 'Upcoming',
  });
  expect(pill(today).label).toBe('Due Feb 19');
  expect(pill('2027-02-18')).toEqual({
    state: 'late',
    tone: 'red',
    label: 'Late · Feb 18',
  });
  expect(pill('2027-02-18', 'arrived')).toEqual({
    state: 'arrived',
    tone: 'green',
    label: 'Arrived',
  });
});
it('maps same-ART mirrors by id and foreign mirrors by delivery day or latest overlap', () => {
  const board = [s1, s2];
  expect(dep.resolveMirrorSprintIndex(null, board, true)).toBeNull();
  expect(dep.resolveMirrorSprintIndex(s2, board, true)).toBe(1);
  const foreign = { ...s1, iterationId: 'foreign' };
  expect(dep.resolveMirrorSprintIndex(foreign, board, true)).toBeNull();
  expect(dep.resolveMirrorSprintIndex(foreign, board, false)).toBe(0);
  for (const scheduledEndDate of ['2027-02-15', '2027-03-01'])
    expect(
      dep.resolveMirrorSprintIndex(
        { ...foreign, scheduledEndDate },
        board,
        false,
      ),
    ).toBe(1);
  expect(dep.resolveMirrorSprintIndex(foreign, [s2], false)).toBeNull();
});
it('reports off-board sources once per active consumer and merges existing load checks', () => {
  const p = {
    ...item,
    id: 'p',
    workItemKey: 'WI-8',
    sprint: { ...s2, piId: 'later' },
  };
  const internal = {
    id: 'edge',
    name: null,
    predecessor: p,
    toWorkItemId: item.id,
  };
  const cross = {
    ...internal,
    id: 'cross',
    name: 'Access',
    predecessor: { ...p, teamId: 'other' },
  };
  const link = {
    external: { ...ext, trainId: 'foreign' },
    workItemId: item.id,
  };
  const issues = dep.evaluateDependencyPlanChecks(
    [
      item,
      { ...item, id: 'b', workItemKey: 'WI-10' },
      { ...item, id: 'removed', isRemoved: true },
    ],
    [
      cross,
      { ...internal, toWorkItemId: 'b' },
      internal,
      { ...internal, toWorkItemId: 'removed' },
      { ...internal, predecessor: { ...p, isRemoved: true } },
      { ...internal, predecessor: item },
    ],
    [
      link,
      { ...link, workItemId: 'hidden' },
      { ...link, external: { ...ext, status: 'arrived' } },
    ],
  );
  expect(issues.map((i) => i.message)).toEqual([
    'WI-2 (S1) depends on WI-8, which is delivered in a later Sprint (S2).',
    'WI-10 (S1) depends on WI-8, which is delivered in a later Sprint (S2).',
    'WI-2 (S1) depends on Alpha · Access, which is delivered in a later Sprint (S2).',
    'WI-2 (S1) depends on Bank · Keys, which is delivered in a later Sprint (S2).',
  ]);
  const loads = evaluateBoardPlanChecks(
    [s1, s2].map((s) => ({ ...s, plannedSp: 20, forecastSp: 10 })),
  );
  const merged = dep.mergeBoardPlanChecks(
    [...issues].reverse(),
    [...loads].reverse(),
  );
  expect(merged.map((i) => i.kind)).toEqual([
    'order',
    'order',
    'cross_team',
    'cross_team',
    'load',
    'load',
  ]);
  expect(merged.slice(-2)).toEqual(loads);
  expect(merged[0]).toMatchObject({
    targetWorkItemId: 'a',
    predecessorWorkItemId: 'p',
    sprintIndex: 0,
  });
});

const id = '00000000-0000-4000-8000-000000000001';
const otherId = '00000000-0000-4000-8000-000000000002';
it('requires the previewed endpoints for internal edits and confirmed risk sets for deletes', () => {
  const endpoints = {
    expectedFromWorkItemId: id,
    expectedToWorkItemId: otherId,
  };
  const edit = dep.UpdateInternalDependencySchema;
  expect(edit.safeParse(endpoints).success).toBe(false);
  expect(edit.safeParse({ name: null }).success).toBe(false);
  expect(edit.safeParse({ ...endpoints, name: null }).success).toBe(true);
  expect(
    edit.safeParse({ ...endpoints, fromWorkItemId: otherId, toWorkItemId: id })
      .success,
  ).toBe(true);
  const confirmation = { confirmed: true, expectedLinkedRiskIds: [] };
  const internal = { ...endpoints, ...confirmation };
  const external = {
    ...confirmation,
    expectedMutationVersion: 1,
    expectedLinkedWorkItemIds: [id],
  };
  for (const [schema, body] of [
    [dep.DeleteInternalDependencySchema, internal],
    [dep.DeleteExternalDependencySchema, external],
  ] as const) {
    expect(schema.parse(body)).toEqual(body);
    expect(schema.safeParse({ ...body, confirmed: false }).success).toBe(false);
    expect(
      schema.safeParse({ ...body, expectedLinkedRiskIds: undefined }).success,
    ).toBe(false);
  }
});
it('supports scoped creation, reuse, open search and atomic tracker changes', () => {
  const briefContext = { teamId: id, piId: otherId };
  const direction = 'successor';
  expect(dep.DependencyCandidatesQuerySchema.parse({})).toEqual({
    limit: 20,
  });
  for (const query of [
    { workItemId: id, direction: 'needs' },
    { role: 'successor', excludeDependencyId: id, ...briefContext },
  ])
    expect(dep.DependencyCandidatesQuerySchema.parse(query)).toMatchObject(
      query,
    );
  expect(
    dep.ListExternalDependenciesQuerySchema.parse({
      trainId: id,
      direction,
    }).direction,
  ).toBe(direction);
  expect(
    dep.CreateInternalDependencySchema.parse({
      briefContext,
      fromWorkItemId: id,
      toWorkItemId: otherId,
    }).briefContext,
  ).toEqual(briefContext);
  expect(
    dep.CreateExternalDependencySchema.parse({
      briefContext,
      trainId: id,
      direction,
      workItemIds: [otherId],
      title: 'Keys',
      provider: 'Bank',
    }).direction,
  ).toBe(direction);
  const link = { workItemId: id, briefContext };
  expect(dep.LinkExternalDependencySchema.parse(link)).toEqual(link);
  const flip = { ...link, flipDirectionConfirmed: true };
  expect(dep.LinkExternalDependencySchema.safeParse(flip).success).toBe(false);
  const preview = {
    expectedMutationVersion: 1,
    expectedLinkedWorkItemIds: [otherId],
  };
  expect(
    dep.LinkExternalDependencySchema.parse({ ...flip, ...preview }),
  ).toEqual({ ...flip, ...preview });
  const update = { ...preview, direction, unlinkWorkItemIds: [otherId] };
  expect(dep.UpdateExternalDependencySchema.parse(update)).toEqual(update);
  expect(dep.UpdateExternalDependencySchema.safeParse(preview).success).toBe(
    false,
  );
});
it('rejects invalid internal links and edits missing their endpoint preview', () => {
  const pair = { fromWorkItemId: id, toWorkItemId: otherId };
  expect(dep.CreateInternalDependencySchema.parse(pair)).toEqual(pair);
  for (const change of [
    { fromWorkItemId: 'x' },
    { toWorkItemId: id },
    { actor: id },
    { name: ' ' },
    { name: 'a'.repeat(161) },
    { note: 'a'.repeat(2001) },
  ])
    expect(
      dep.CreateInternalDependencySchema.safeParse({ ...pair, ...change })
        .success,
    ).toBe(false);
  expect(dep.UpdateInternalDependencySchema.safeParse({}).success).toBe(false);
  expect(
    dep.UpdateInternalDependencySchema.safeParse({ ...pair, note: 'new' })
      .success,
  ).toBe(false);
});
it('accepts bounded candidate queries with validated viewer timezone only', () => {
  const query = { workItemId: id, direction: 'needed_by' };
  const schema = dep.DependencyCandidatesQuerySchema;
  expect(schema.parse(query).limit).toBe(20);
  expect(schema.parse({ ...query, limit: '50', tz: 'Asia/Manila' }).limit).toBe(
    50,
  );
  for (const change of [
    { limit: '51' },
    { limit: 0 },
    { limit: 1.2 },
    { direction: 'from' },
    { tz: 'Mars/West' },
    { today: '2027-01-01' },
  ])
    expect(schema.safeParse({ ...query, ...change }).success).toBe(false);
  expect(
    dep.ListExternalDependenciesQuerySchema.safeParse({
      trainId: id,
      q: 'Keys',
      workItemId: id,
    }).success,
  ).toBe(true);
  expect(
    dep.ListExternalDependenciesQuerySchema.safeParse({
      trainId: id,
      actor: 'viewer',
    }).success,
  ).toBe(false);
});
it('requires a board consumer and deduplicates selected work items', () => {
  const base = { trainId: id, title: ' Keys ', provider: 'Bank' };
  const schema = dep.CreateExternalDependencySchema;
  expect(schema.parse(base)).toMatchObject({ title: 'Keys', workItemIds: [] });
  expect(
    schema.parse({ ...base, boardTeamId: id, workItemIds: [otherId, otherId] })
      .workItemIds,
  ).toEqual([otherId]);
  for (const change of [
    { boardTeamId: id },
    { boardTeamId: id, workItemIds: [] },
    { title: '' },
    { provider: ' ' },
    { provider: 'a'.repeat(121) },
    { contact: 'a'.repeat(201) },
    { expectedDate: '2027-02-29' },
    { status: 'arrived' },
    { today: '2027-02-01' },
  ])
    expect(schema.safeParse({ ...base, ...change }).success).toBe(false);
  expect(dep.LinkExternalDependencySchema.parse({ workItemId: id })).toEqual({
    workItemId: id,
  });
  expect(
    dep.LinkExternalDependencySchema.safeParse({ workItemId: id, actor: id })
      .success,
  ).toBe(false);
});
it('accepts independent edits and binds deletion to a version and confirmed set', () => {
  const version = { expectedMutationVersion: 1 };
  const edit = dep.UpdateExternalDependencySchema;
  for (const change of [
    { expectedDate: '2027-02-01' },
    { unlinkWorkItemIds: [id] },
    { status: 'arrived' },
  ])
    expect(edit.parse({ ...version, ...change })).toEqual({
      ...version,
      ...change,
    });
  for (const bad of [
    version,
    { status: 'arrived' },
    { ...version, status: 'late' },
    { ...version, title: ' ' },
    { ...version, trainId: id },
    { ...version, landingSprintId: null },
  ])
    expect(edit.safeParse(bad).success).toBe(false);
  const confirm = {
    ...version,
    confirmed: true,
    expectedLinkedWorkItemIds: [id],
    expectedLinkedRiskIds: [],
  };
  expect(dep.DeleteExternalDependencySchema.parse(confirm)).toEqual(confirm);
  for (const bad of [
    { ...version, confirmed: true },
    { ...confirm, confirmed: false },
    { ...confirm, expectedMutationVersion: 0 },
    { ...confirm, expectedLinkedWorkItemIds: ['bad'] },
  ])
    expect(dep.DeleteExternalDependencySchema.safeParse(bad).success).toBe(
      false,
    );
});
it('bounds tracker coordinates to the committed column', () => {
  const data = {
    teamId: id,
    piId: id,
    targetIterationId: otherId,
    yPx: 0,
    expectedMutationVersion: 1,
  };
  const max = SPRINT_COL_WIDTH - CARD_WIDTH;
  for (const xPx of [0, max])
    expect(
      dep.MoveExternalDependencySprintSchema.safeParse({ ...data, xPx })
        .success,
    ).toBe(true);
  for (const xPx of [-1, 1.1, max + 1])
    expect(
      dep.MoveExternalDependencySprintSchema.safeParse({ ...data, xPx })
        .success,
    ).toBe(false);
});

const outgoing = {
  ...ext,
  direction: 'successor' as const,
  status: 'arrived' as const,
};
it('uses provider order for outgoing needs even with an old arrival flag', () => {
  expect(dep.evaluateExternalSprintTiming(outgoing, item)).toBe('on_time');
  expect(
    dep.evaluateExternalSprintTiming(outgoing, { ...item, sprint: s2 }),
  ).toBe('same_sprint');
  expect(
    dep.evaluateExternalSprintTiming(
      { ...outgoing, landingSprint: null },
      item,
    ),
  ).toBe('not_evaluable');
  expect(
    dep.evaluateExternalSprintTiming(outgoing, { ...item, sprint: null }),
  ).toBe('not_evaluable');
  const provider = { ...item, sprint: s2 };
  const need = { ...outgoing, landingSprint: s1 };
  expect(dep.evaluateExternalSprintTiming(need, provider)).toBe('late');
  expect(
    dep.evaluateDependencyPlanChecks(
      [provider],
      [],
      [{ external: need, workItemId: item.id }],
    ),
  ).toMatchObject([
    {
      kind: 'cross_team',
      sourceKind: 'external_dependency',
      targetWorkItemId: item.id,
      message: 'WI-2 (S2) is needed by Bank · Keys in an earlier Sprint (S1).',
    },
  ]);
  expect(
    dep.evaluateExternalBriefStatus(
      { ...need, expectedDate: null },
      provider,
      first.startDate,
    ),
  ).toMatchObject({
    statusLabel: 'Late · S2',
    statusTone: 'red',
    calendarStatus: null,
  });
});
it('compares the shifted provider end against the canonical outside window', () => {
  const need = {
    ...outgoing,
    trainId: 'foreign',
    landingSprint: schedule(first, -1),
  };
  const provider = iteration('P', first.startDate, '2027-02-15');
  const status = (sprint: typeof s1) =>
    dep.evaluateExternalSprintTiming(need, { ...item, sprint });
  expect(status(schedule(provider, -1))).toBe('same_sprint');
  expect(status(schedule(provider))).toBe('late');
  expect(status({ ...s1, scheduledEndDate: first.startDate })).toBe(
    'same_sprint',
  );
  expect(status({ ...s1, scheduledEndDate: '2027-01-29' })).toBe('on_time');
});
it('places undated incoming needs first and outgoing needs last without a false late check', () => {
  const early = { ...item, sprint: { ...s1, iterationId: '2706' } };
  const late = { ...item, id: 'b', sprint: { ...s2, iterationId: '2708' } };
  const links = [late, early];
  expect(dep.deriveUndatedLandingSprintId('predecessor', links)).toBe('2706');
  const landingId = dep.deriveUndatedLandingSprintId('successor', links);
  expect(landingId).toBe('2708');
  const external = {
    ...outgoing,
    landingSprint: links.find((i) => i.sprint.iterationId === landingId)!
      .sprint,
  };
  expect(
    dep.evaluateDependencyPlanChecks(
      links,
      [],
      links.map((i) => ({ external, workItemId: i.id })),
    ),
  ).toEqual([]);
  expect(dep.deriveUndatedLandingSprintId('successor', [])).toBeNull();
  expect(
    dep.deriveUndatedLandingSprintId('predecessor', [
      { ...item, sprint: null },
      { ...item, isRemoved: true },
    ]),
  ).toBeNull();
});
it('assigns only same-PI gaps to the previous Sprint and gives archived dates priority', () => {
  const land = dep.deriveLandingSprintIdAcrossArt;
  const gap = '2027-02-13';
  expect(land(gap, [second, first], [])).toBe('S1');
  expect(land(gap, [first, { ...second, piId: 'next' }], [])).toBeNull();
  expect(land(gap, [first, second], [iteration('old', gap, gap)])).toBeNull();
  for (const date of ['2027-01-31', '2027-03-01'])
    expect(land(date, [first, second], [])).toBeNull();
  for (const date of [second.startDate, second.endDate])
    expect(land(date, [first, second], [])).toBe('S2');
});
it('keeps incoming calendar urgency and Sprint timing distinct in the brief', () => {
  const today = '2027-02-09';
  const due = { ...ext, expectedDate: '2027-02-05' };
  const brief = dep.evaluateExternalBriefStatus;
  expect(
    brief({ ...due, expectedDate: '2027-02-10' }, item, today),
  ).toMatchObject({
    sprintTimingStatus: 'late',
    calendarStatus: { state: 'upcoming' },
    statusLabel: 'Late · S2',
    statusTone: 'red',
    targetSprintName: 'S1',
  });
  expect(
    brief({ ...due, landingSprint: s1 }, { ...item, sprint: s2 }, today),
  ).toMatchObject({
    sprintTimingStatus: 'on_time',
    calendarStatus: { state: 'late' },
    statusLabel: 'Late · Feb 5',
    statusTone: 'red',
  });
  expect(brief(due, item, today)).toMatchObject({
    statusLabel: 'Late · S2',
    statusTone: 'red',
    statusTooltip:
      'Expected Feb 5 (overdue) · Landing Sprint S2 is after required Sprint S1',
  });
  expect(brief({ ...due, status: 'arrived' }, item, today)).toMatchObject({
    statusLabel: 'Arrived',
    statusTone: 'green',
  });
  expect(
    brief({ ...due, expectedDate: null, landingSprint: null }, item, today),
  ).toMatchObject({
    statusLabel: 'Upcoming',
    statusTooltip: expect.stringContaining('No expected date'),
  });
});
