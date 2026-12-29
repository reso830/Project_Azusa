import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { seedMockData } from '../../scripts/db/mock-data';
import {
  features,
  workItems,
  appMetadata,
  pis,
  riskLinks,
  risks,
  riskHistoryEvents,
} from '@/persistence/schema';
import type { TeamPiBoardView } from '@/domain/pi-board';
import { vi, beforeEach, afterEach } from 'vitest';
import { FoundationError, getDbContext } from '@/persistence/client';
import { GET } from '@/app/api/pi-board/route';

import { POST as add } from '@/app/api/dependencies/route';
import {
  PATCH as edit,
  DELETE as remove,
} from '@/app/api/dependencies/[id]/route';
import { GET as candidates } from '@/app/api/dependencies/candidates/route';
import {
  GET as list,
  POST as create,
} from '@/app/api/external-dependencies/route';
import { PATCH, DELETE } from '@/app/api/external-dependencies/[id]/route';
import { POST as link } from '@/app/api/external-dependencies/[id]/links/route';
import { DELETE as unlink } from '@/app/api/external-dependencies/[id]/links/[workItemId]/route';
import { POST as move } from '@/app/api/external-dependencies/[id]/move-sprint/route';
import { GET as detail } from '@/app/api/work-items/[id]/route';
import { POST as duplicate } from '@/app/api/work-items/[id]/duplicate/route';
import { GET as page } from '@/app/api/registry/features/[id]/page/route';
import { PUT as place } from '@/app/api/pi-board/placement/route';
import { PUT as resize } from '@/app/api/pi-board/lanes/route';
import { EXTERNAL_DEPENDENCIES_LANE as lane } from '@/domain/pi-board';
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

vi.mock(import('../../src/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(clock.today + 'T12:00:00Z'));
  vi.mocked(getDbContext).mockResolvedValue({
    client,
    db,
    dbDir: '',
    backupDir: '',
    migrationsFolder: '',
    release: async () => {},
    startupBackup: { trigger: 'skipped_cold_start' },
  });
});
afterEach(() => {
  vi.useRealTimers();
});
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (
  method = 'GET',
  body?: unknown,
  query: Record<string, string> = {},
  tz?: string,
) =>
  new Request('http://localhost/api/?' + new URLSearchParams(query), {
    method,
    body: JSON.stringify(body),
    headers: tz ? { 'X-Azusa-Time-Zone': tz } : {},
  });
async function check(result: Promise<Response>, status = 200) {
  const response = await result;
  const json = await response.json();
  expect(response.status, JSON.stringify(json.error)).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  if (status >= 400)
    expect(json.error.code).toBe(
      new Map([
        [400, 'VALIDATION_ERROR'],
        [404, 'NOT_FOUND'],
        [409, 'CONFLICT'],
        [503, 'DB_UNAVAILABLE'],
      ]).get(status),
    );
  return json;
}
const board = (): Promise<TeamPiBoardView> =>
  check(GET(req('GET', undefined, scope)));

async function confirmRiskDrift(
  targetType: 'internal_dependency' | 'external_dependency',
  targetId: string,
  submit: (ids: string[]) => Promise<Response>,
) {
  const riskId = crypto.randomUUID();
  await db.insert(risks).values({
    ...scope,
    trainId: saved.trainId,
    id: riskId,
    title: 'Delivery risk',
    riskKey: targetType === 'internal_dependency' ? 'R-91' : 'R-92',
  });
  const link = { riskId, targetType, targetId };
  await db.insert(riskLinks).values(link);
  expect((await check(submit([]), 409)).error.currentLinkedRisks).toMatchObject(
    [{ id: riskId }],
  );
  await db.delete(riskLinks).where(eq(riskLinks.riskId, riskId));
  expect((await check(submit([riskId]), 409)).error.currentLinkedRisks).toEqual(
    [],
  );
  await db.insert(riskLinks).values(link);
  await check(submit([riskId]));
  expect(
    await db.select().from(riskLinks).where(eq(riskLinks.riskId, riskId)),
  ).toEqual([]);
  expect(
    await db.select().from(risks).where(eq(risks.id, riskId)),
  ).toMatchObject([{ mutationVersion: 2 }]);
  expect(
    await db
      .select()
      .from(riskHistoryEvents)
      .where(eq(riskHistoryEvents.riskId, riskId)),
  ).toMatchObject([{ eventType: 'links_changed' }]);
}

it('validates both directions, live conflict previews and server provenance', async () => {
  const b = await board();
  const from = b.workItems.find(
    (i) => i.title === 'Preselect the default saved card at checkout',
  )!;
  const to = b.workItems.find(
    (i) => i.title === 'Show wallet buttons on the payment step',
  )!;
  const search = {
    workItemId: from.id,
    q: to.workItemKey,
    direction: 'needed_by',
  };
  const results = await check(candidates(req('GET', undefined, search)));
  expect(results.candidates).toMatchObject([
    { id: to.id, wouldCreateCycle: true },
  ]);
  const pair = { fromWorkItemId: from.id, toWorkItemId: to.id };
  await check(add(req('POST', pair)), 409);
  await check(add(req('POST', { ...pair, actor: 'user' })), 400);
  await check(add(req('POST', { ...pair, toWorkItemId: from.id })), 400);
  await check(
    add(req('POST', { ...pair, toWorkItemId: crypto.randomUUID() })),
    404,
  );
  const copy = await check(
    duplicate(req('POST', { title: 'API test' }), ctx(from.id)),
    201,
  );
  expect(copy.dependencies.predecessors).toEqual([]);
  const body = { ...pair, toWorkItemId: copy.id };
  await check(
    add(
      req('POST', {
        ...body,
        briefContext: { ...scope, piId: crypto.randomUUID() },
      }),
    ),
    400,
  );
  const { dependency } = await check(
    add(req('POST', { ...body, briefContext: scope })),
    201,
  );
  const endpoints = {
    expectedFromWorkItemId: from.id,
    expectedToWorkItemId: copy.id,
  };
  const stale = { ...endpoints, expectedToWorkItemId: to.id };
  expect(dependency.createdBy).toMatch(/^member:/);
  await check(add(req('POST', body)), 409);
  expect(
    (
      await check(
        edit(
          req('PATCH', { ...endpoints, name: 'Blocker' }),
          ctx(dependency.id),
        ),
      )
    ).dependency.displayName,
  ).toBe('Blocker');
  expect(
    (await check(detail(req(), ctx(copy.id)))).dependencies.predecessors[0]
      .dependencyId,
  ).toBe(dependency.id);
  expect(
    (await check(page(req(), ctx(saved.id)))).dependencies.internal,
  ).toContainEqual(expect.objectContaining({ dependencyId: dependency.id }));
  const open = await check(
    candidates(req('GET', undefined, { ...scope, q: from.workItemKey })),
  );
  expect(open.candidates).toContainEqual(
    expect.objectContaining({ id: from.id, featureKey: saved.featureKey }),
  );
  const reselect = await check(
    candidates(
      req('GET', undefined, {
        workItemId: copy.id,
        role: 'predecessor',
        q: from.workItemKey,
        excludeDependencyId: dependency.id,
      }),
    ),
  );
  expect(reselect.candidates).toContainEqual(
    expect.objectContaining({
      id: from.id,
      alreadyLinked: false,
      wouldCreateCycle: false,
    }),
  );
  await check(
    edit(req('PATCH', { ...stale, name: 'Stale' }), ctx(dependency.id)),
    409,
  );
  await check(remove(req('DELETE'), ctx(dependency.id)), 400);
  const drift = await check(
    remove(
      req('DELETE', { ...stale, confirmed: true, expectedLinkedRiskIds: [] }),
      ctx(dependency.id),
    ),
    409,
  );
  expect(drift.error).toMatchObject({
    currentFromWorkItemId: from.id,
    currentToWorkItemId: copy.id,
  });
  const submit = (expectedLinkedRiskIds: string[]) =>
    remove(
      req('DELETE', { ...endpoints, confirmed: true, expectedLinkedRiskIds }),
      ctx(dependency.id),
    );
  await confirmRiskDrift('internal_dependency', dependency.id, submit);
  await check(submit([]), 404);
  await check(
    candidates(req('GET', undefined, { ...search, today: '2027-01-01' })),
    400,
  );
  vi.mocked(getDbContext).mockRejectedValueOnce(
    new FoundationError('query', 'Unavailable', 'Restart'),
  );
  await check(candidates(req('GET', undefined, search)), 503);
});
it('validates ART scope and atomic delete, link and unlink', async () => {
  const items = await db.select().from(workItems);
  const removed = items.find((i) => i.isRemoved)!;
  const foreign = items.find((i) => i.trainId !== saved.trainId && i.sprintId)!;
  const b = await board();
  const [a, c] = b.workItems;
  const body = {
    trainId: saved.trainId,
    title: 'Credentials',
    provider: 'Bank',
    boardTeamId: scope.teamId,
    workItemIds: [a!.id],
  };
  for (const change of [
    { workItemIds: [] },
    { piId: foreign.piId },
    { landingSprintId: foreign.sprintId },
    { today: clock.today },
    { actor: 'manual' },
  ])
    await check(create(req('POST', { ...body, ...change })), 400);
  await check(create(req('POST', { ...body, workItemIds: [removed.id] })), 409);
  const wrongScope = { ...scope, piId: crypto.randomUUID() };
  await check(create(req('POST', { ...body, briefContext: wrongScope })), 400);
  const { externalDependency: e } = await check(
    create(req('POST', { ...body, briefContext: scope })),
    201,
  );
  const context = ctx(e.id);
  const byKey = await check(
    list(
      req('GET', undefined, {
        trainId: saved.trainId,
        q: a!.workItemKey.toLowerCase(),
      }),
    ),
  );
  expect(byKey.externalDependencies).toContainEqual(
    expect.objectContaining({ id: e.id }),
  );
  await check(
    PATCH(
      req('PATCH', {
        expectedMutationVersion: 1,
        landingSprintId: foreign.sprintId,
      }),
      context,
    ),
    400,
  );
  for (const workItemId of [foreign.id, removed.id, a!.id])
    await check(link(req('POST', { workItemId }), context), 409);
  await check(
    link(req('POST', { workItemId: c!.id, briefContext: wrongScope }), context),
    400,
  );
  await check(
    link(req('POST', { workItemId: c!.id, briefContext: scope }), context),
    201,
  );
  const confirmation = {
    confirmed: true,
    expectedLinkedRiskIds: [],
    expectedMutationVersion: 1,
    expectedLinkedWorkItemIds: [a!.id],
  };
  await check(
    DELETE(req('DELETE', { ...confirmation, confirmed: false }), context),
    400,
  );
  for (const expectedMutationVersion of [1, 2]) {
    const conflict = await check(
      DELETE(
        req('DELETE', { ...confirmation, expectedMutationVersion }),
        context,
      ),
      409,
    );
    expect(conflict.error.currentLinkedWorkItems).toHaveLength(2);
  }
  const unlinkC = () =>
    unlink(req('DELETE'), {
      params: Promise.resolve({ id: e.id, workItemId: c!.id }),
    });
  const result = await check(unlinkC());
  expect(result.remainingLinkCount).toBe(1);
  await check(unlinkC(), 404);
  await confirmRiskDrift('external_dependency', e.id, (expectedLinkedRiskIds) =>
    DELETE(
      req('DELETE', {
        ...confirmation,
        expectedLinkedRiskIds,
        expectedMutationVersion: result.mutationVersion,
      }),
      context,
    ),
  );
  await check(
    PATCH(
      req('PATCH', { expectedMutationVersion: 1, status: 'arrived' }),
      context,
    ),
    404,
  );
});
it('confirms shared direction changes before linking or staging unlinks', async () => {
  const [a, b] = (await board()).workItems;
  const { externalDependency: record } = await check(
    create(
      req('POST', {
        trainId: saved.trainId,
        provider: 'Partner',
        title: 'Tracker reversal',
        workItemIds: [a!.id],
        direction: 'successor',
        note: 'Keep this note',
      }),
    ),
    201,
  );
  const context = ctx(record.id);
  const preview = {
    expectedMutationVersion: record.mutationVersion,
    expectedLinkedWorkItemIds: [a!.id],
  };
  const search = async (direction: string) =>
    (
      await check(
        list(
          req('GET', undefined, {
            trainId: saved.trainId,
            direction,
            q: 'Tracker reversal',
          }),
        ),
      )
    ).externalDependencies;
  expect(await search('predecessor')).toEqual([]);
  expect(await search('successor')).toMatchObject([
    { id: record.id, linkedRisks: [], landingSprintManual: false },
  ]);
  await check(
    PATCH(req('PATCH', { ...preview, status: 'arrived' }), context),
    409,
  );
  const flip = { ...preview, flipDirectionConfirmed: true, workItemId: b!.id };
  await check(
    link(req('POST', { ...flip, expectedLinkedWorkItemIds: [] }), context),
    409,
  );
  await check(
    link(
      req('POST', {
        ...flip,
        expectedMutationVersion: record.mutationVersion + 1,
      }),
      context,
    ),
    409,
  );
  await check(link(req('POST', flip), context), 201);
  // The link above is now drift relative to the original preview.
  for (const submit of [
    () => PATCH(req('PATCH', { ...preview, direction: 'successor' }), context),
    // Someone else already applied the requested direction.
    () =>
      PATCH(req('PATCH', { ...preview, direction: 'predecessor' }), context),
    () => link(req('POST', flip), context),
  ]) {
    const { error } = await check(submit(), 409);
    const current = {
      currentLinkedWorkItems: expect.arrayContaining(
        [a!.id, b!.id].map((id) => expect.objectContaining({ id })),
      ),
    };
    expect(error).toMatchObject(current);
    expect(error.details[0]).toMatchObject(current);
    expect(error.currentLinkedWorkItems).toHaveLength(2);
  }
  const stale = await check(
    PATCH(
      req('PATCH', {
        expectedMutationVersion: record.mutationVersion,
        title: 'Stale title',
      }),
      context,
    ),
    409,
  );
  expect(stale.error.details).toEqual([]);
  const [incoming] = await search('predecessor');
  expect(incoming.linkedWorkItems).toHaveLength(2);
  const swap = {
    direction: 'successor',
    expectedMutationVersion: incoming.mutationVersion,
    unlinkWorkItemIds: [a!.id],
  };
  await check(
    PATCH(
      req('PATCH', { ...swap, expectedLinkedWorkItemIds: [b!.id] }),
      context,
    ),
    409,
  );
  expect((await search('predecessor'))[0].linkedWorkItems).toHaveLength(2);
  const changed = await check(
    PATCH(
      req('PATCH', { ...swap, expectedLinkedWorkItemIds: [b!.id, a!.id] }),
      context,
    ),
  );
  expect(changed.externalDependency).toMatchObject({
    direction: 'successor',
    linkedWorkItems: [{ id: b!.id }],
    note: 'Keep this note',
  });
});
it('places trackers only in their current column and moves only from a visible board', async () => {
  const b = await board();
  const [first, second] = b.sprints;
  const { externalDependency: e } = await check(
    create(
      req('POST', {
        trainId: saved.trainId,
        title: 'Launch',
        provider: 'Bank',
        workItemIds: [b.workItems[0]!.id],
        landingSprintId: second!.iterationId,
      }),
    ),
    201,
  );
  const data = {
    ...scope,
    view: 'stories',
    subjectType: 'external_dependency',
    subjectId: e.id,
    visualLaneKey: lane,
    xPx: 18,
    yPx: 16,
  };
  await check(
    place(req('PUT', { ...data, iterationId: first!.iterationId })),
    409,
  );
  await check(place(req('PUT', { ...data, iterationId: second!.iterationId })));
  await check(
    place(
      req('PUT', {
        ...data,
        subjectType: 'cross_team_mirror',
        subjectId: b.crossTeamMirrors[0]!.id,
      }),
    ),
    409,
  );
  const height = { ...scope, view: 'stories', laneKey: lane, heightPx: 500 };
  await check(resize(req('PUT', { ...height, view: 'features' })), 400);
  await check(resize(req('PUT', { ...height, heightPx: 199 })), 400);
  await check(resize(req('PUT', height)));
  const other = (await db.select().from(pis)).find(
    (p) => p.trainId === saved.trainId && p.id !== scope.piId,
  )!;
  const change = {
    ...scope,
    targetIterationId: first!.iterationId,
    xPx: 18,
    yPx: 16,
    expectedMutationVersion: e.mutationVersion,
  };
  for (const patch of [
    { piId: other.id },
    {
      teamId: b.crossTeamMirrors.find((m) => m.sourceTrainId === saved.trainId)!
        .sourceTeamId,
    },
  ])
    await check(move(req('POST', { ...change, ...patch }), ctx(e.id)), 409);
  await check(move(req('POST', change), ctx(e.id)));
  await check(move(req('POST', change), ctx(e.id)), 409);
});
it('uses the same viewer day in list, work item and Feature reads across midnight', async () => {
  vi.setSystemTime(new Date('2027-01-08T17:00:00Z'));
  await db
    .delete(appMetadata)
    .where(eq(appMetadata.key, 'local_operator_member_id'));
  const item = (await board()).workItems.find((c) => c.featureId === saved.id)!;
  const { externalDependency: e } = await check(
    create(
      req('POST', {
        trainId: saved.trainId,
        title: 'Midnight',
        provider: 'Partner',
        workItemIds: [item.id],
        expectedDate: '2027-01-08',
      }),
    ),
    201,
  );
  await check(
    PATCH(
      req('PATCH', {
        expectedMutationVersion: e.mutationVersion,
        note: 'Ready',
      }),
      ctx(e.id),
    ),
  );
  for (const [tz, state] of [
    ['Asia/Manila', 'late'],
    ['America/New_York', 'upcoming'],
  ] as const) {
    const rows = (
      await check(
        list(
          req('GET', undefined, {
            trainId: saved.trainId,
            tz,
            q: 'midnight',
            workItemId: item.id,
          }),
        ),
      )
    ).externalDependencies;
    expect(rows).toMatchObject([
      { id: e.id, alreadyLinked: true, calendarStatus: { state } },
    ]);
    for (const response of [
      detail(req('GET', undefined, {}, tz), ctx(item.id)),
      page(req('GET', undefined, {}, tz), ctx(saved.id)),
    ]) {
      const read = await check(response);
      expect(read.dependencies.external).toContainEqual(
        expect.objectContaining({
          externalDependencyId: e.id,
          calendarStatus: expect.objectContaining({ state }),
        }),
      );
    }
  }
});
