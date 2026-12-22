import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { seedMockData } from '../../scripts/db/mock-data';
import { features, projects, appMetadata } from '@/persistence/schema';
import type { TeamPiBoardView } from '@/domain/pi-board';
import { vi, beforeEach, afterEach } from 'vitest';
import { FoundationError, getDbContext } from '@/persistence/client';
import { GET } from '@/app/api/pi-board/route';
import { GET as capacity } from '@/app/api/capacity/route';
import { POST as drop } from '@/app/api/pi-board/drop/route';
import { PUT as place } from '@/app/api/pi-board/placement/route';
import { PUT as resize } from '@/app/api/pi-board/lanes/route';
import { POST as create } from '@/app/api/pi-board/buffers/route';
import { PATCH, DELETE } from '@/app/api/pi-board/buffers/[id]/route';
import { POST as move } from '@/app/api/pi-board/buffers/[id]/move/route';
import { GET as page } from '@/app/api/registry/features/[id]/page/route';
import { GET as impact } from '@/app/api/registry/features/[id]/impact/route';
import { POST as comment } from '@/app/api/registry/features/[id]/comments/route';
import { PATCH as edit } from '@/app/api/registry/features/[id]/route';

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
it('uses the viewer day across Board, Feature and Capacity at midnight', async () => {
  vi.setSystemTime(new Date('2027-01-08T17:00:00Z'));
  expect(
    (await check(GET(req('GET', undefined, scope, 'America/New_York')))).today,
  ).toBe('2027-01-09');
  const linked = await db
    .delete(appMetadata)
    .where(eq(appMetadata.key, 'local_operator_member_id'))
    .returning();
  for (const [tz, today] of [
    ['Asia/Manila', '2027-01-09'],
    ['America/New_York', '2027-01-08'],
  ] as const) {
    const b = await check(GET(req('GET', undefined, { ...scope, tz })));
    expect(b.today).toBe(today);
    const cap = await check(capacity(req('GET', undefined, scope, tz)));
    expect(cap.iterations[1].isCurrent).toBe(today === '2027-01-08');
    expect(cap.iterations[1].isCurrent).toBe(b.sprints[1].isCurrent);
    expect(
      (await check(page(req('GET', undefined, {}, tz), ctx(saved.id)))).today,
    ).toBe(today);
  }
  await db.insert(appMetadata).values(linked);
  await check(
    GET(req('GET', undefined, { ...scope, today: clock.today })),
    400,
  );
  await check(GET(req('GET', undefined, { ...scope, tz: 'Bad/Zone' })), 400);
  await check(page(req(), ctx(crypto.randomUUID())), 404);
  vi.mocked(getDbContext).mockRejectedValueOnce(
    new FoundationError('query', 'Unavailable', 'Restart'),
  );
  await check(GET(req('GET', undefined, scope)), 503);
});
it('resizes, places and validates atomic drops', async () => {
  const b = await board();
  const c = b.workItems.find((c) => !c.isClosed && c.sprintIndex === 0)!;
  await check(
    resize(
      req('PUT', {
        ...scope,
        view: 'stories',
        laneKey: c.projectId,
        heightPx: 700,
      }),
    ),
  );
  await check(
    place(
      req('PUT', {
        ...scope,
        view: 'stories',
        subjectType: 'work_item',
        subjectId: c.id,
        visualLaneKey: c.projectId,
        xPx: c.placement.xPx,
        yPx: 100,
      }),
    ),
  );
  const data = {
    ...scope,
    workItemId: c.id,
    expectedMutationVersion: c.mutationVersion,
    targetSprintId: b.sprints[1]!.iterationId,
    action: 'move',
    xPx: 0,
    yPx: 90,
  };
  await check(drop(req('POST', { ...data, xPx: 356 })), 400);
  await check(
    drop(req('POST', { ...data, xPx: 356, action: 'make_stretch' })),
    409,
  );
  expect(await check(drop(req('POST', data)))).toMatchObject({
    workItem: { id: c.id },
    placement: { xPx: 0 },
    advisoryWarnings: expect.any(Array),
  });
  await check(drop(req('POST', data)), 409);
});
it('enforces lane membership and Buffer mutation versions', async () => {
  const b = await board();
  const c = b.buffers[0]!;
  const foreign = (await db.select().from(projects)).find(
    (p) => !b.lanes.some((l) => l.projectId === p.id),
  )!.id;
  const data = {
    ...scope,
    categoryId: c.categoryId,
    iterationId: c.iterationId,
    holderMemberId: c.holder!.id,
    title: 'Test',
    sizeSp: 2,
    visualLaneKey: b.lanes[0]!.laneKey,
  };
  await check(create(req('POST', { ...data, visualLaneKey: foreign })), 409);
  const context = ctx((await check(create(req('POST', data)), 201)).buffer.id);
  await check(
    PATCH(
      req('PATCH', { iterationId: c.iterationId, expectedMutationVersion: 1 }),
      context,
    ),
    400,
  );
  await check(
    PATCH(
      req('PATCH', {
        title: 'Edited',
        holderMemberId: null,
        expectedMutationVersion: 1,
      }),
      context,
    ),
  );
  expect(
    (await board()).buffers.find((row) => row.title === 'Edited')?.holder,
  ).toBeNull();
  const change = {
    ...scope,
    expectedMutationVersion: 2,
    targetIterationId: b.sprints[1]!.iterationId,
    visualLaneKey: data.visualLaneKey,
    xPx: 0,
    yPx: 100,
  };
  await check(
    move(req('POST', { ...change, visualLaneKey: foreign }), context),
    409,
  );
  await check(move(req('POST', change), context));
  await check(DELETE(req('DELETE'), context), 400);
  await check(
    DELETE(req('DELETE', undefined, { expectedMutationVersion: '3' }), context),
  );
});
it('returns sibling Feature and impact summary properties and checks revisions', async () => {
  const context = ctx(saved.id);
  await check(comment(req('POST', { body: 'Ready' }), context), 201);
  const { previewRevision } = await check(
    impact(req('GET', undefined, { projectId: saved.projectId }), context),
  );
  await check(
    edit(
      req('PATCH', { expectedImpactPreviewRevision: previewRevision }),
      context,
    ),
    400,
  );
  expect(
    await check(edit(req('PATCH', { name: 'Card details' }), context)),
  ).toMatchObject({
    feature: { id: saved.id },
    impactSummary: { movedWorkItemCount: 0 },
  });
  await check(
    edit(
      req('PATCH', {
        projectId: saved.projectId,
        expectedImpactPreviewRevision: previewRevision,
      }),
      context,
    ),
    409,
  );
});
