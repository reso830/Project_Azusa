import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { GET } from '@/app/api/backlog/route';
import { POST } from '@/app/api/backlog/move/route';
import * as work from '@/app/api/work-items/route';
import * as detail from '@/app/api/work-items/[id]/route';
import * as draft from '@/app/api/work-items/draft-options/route';
import * as transfer from '@/app/api/work-items/[id]/move-team/route';
import * as close from '@/app/api/work-items/[id]/close/route';
import * as reopen from '@/app/api/work-items/[id]/reopen/route';
import * as remove from '@/app/api/work-items/[id]/remove/route';
import * as restore from '@/app/api/work-items/[id]/restore/route';
import * as duplicate from '@/app/api/work-items/[id]/duplicate/route';
import * as changeType from '@/app/api/work-items/[id]/change-type/route';
import { createWorkItem } from '@/application/work-items/work-item-service';
import {
  closeWorkItem,
  removeWorkItem,
  deleteWorkItem,
} from '@/application/work-items/work-item-lifecycle-service';
import {
  FoundationError,
  getCachedDbError,
  getDbContext,
} from '@/persistence/client';
import { iterations, pis } from '@/persistence/schema';
import { workItemFixture, workItemToday } from '../support/work-item-fixture';
import {
  setLocalOperator,
  unlinkLocalOperator,
} from '@/application/preferences/preferences-service';

vi.mock(import('@/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));
const started = vi.hoisted(() => ({ team: '', sprint: '' }));
vi.mock(import('@/application/backlog/backlog-service'), async (original) => {
  const actual = await original();
  return {
    ...actual,
    moveBacklogItem: (
      db: Parameters<typeof actual.moveBacklogItem>[0],
      input: unknown,
    ) =>
      actual.moveBacklogItem(db, input, {
        isSprintStarted: (_tx, team, sprint) =>
          team === started.team && sprint === started.sprint,
      }),
  };
});

let f: Awaited<ReturnType<typeof workItemFixture>>;
beforeAll(async () => {
  vi.setSystemTime(new Date('2027-01-20T12:00:00Z'));
  f = await workItemFixture();
  vi.mocked(getDbContext).mockResolvedValue({
    client: f.client,
    db: Object.assign(f.db, { $client: f.client }),
    dbDir: '',
    backupDir: '',
    migrationsFolder: '',
    startupBackup: { trigger: 'skipped_cold_start' },
    release: async () => {},
  });
}, 30_000);
afterAll(async () => {
  await f.client.close();
  vi.useRealTimers();
});

function request(method: string, path = '', body?: unknown, tz?: string) {
  return new Request('http://127.0.0.1/api/backlog' + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: tz ? { 'X-Azusa-Time-Zone': tz } : undefined,
  });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
async function json(response: Promise<Response>, status: number) {
  const res = await response;
  const body = await res.json();
  expect(res.status, JSON.stringify(body)).toBe(status);
  expect(res.headers.get('cache-control')).toBe('no-store');
  return body;
}
async function error(
  response: Promise<Response>,
  status: number,
  code: string,
) {
  expect(await json(response, status)).toMatchObject({
    error: { code, message: expect.any(String) },
  });
}

it('serves scoped reads and atomic moves with strict validation, versions, and conflict envelopes', async () => {
  const item = await createWorkItem(f.db, f.storyInput, workItemToday);
  const anchor = await createWorkItem(
    f.db,
    { ...f.storyInput, sprintId: f.sprint },
    workItemToday,
  );
  const other = await createWorkItem(
    f.db,
    { ...f.storyInput, teamId: f.nextTeam },
    workItemToday,
  );
  const assigned = await createWorkItem(
    f.db,
    { ...f.storyInput, piId: f.pi },
    workItemToday,
  );
  const removed = await createWorkItem(f.db, f.storyInput, workItemToday);
  await removeWorkItem(
    f.db,
    removed.id,
    { reason: 'Not needed anymore' },
    workItemToday,
  );
  const closed = await createWorkItem(f.db, f.storyInput, workItemToday);
  const closing = await closeWorkItem(
    f.db,
    closed.id,
    { force: true },
    workItemToday,
  );
  if (!closing.workItem) throw Error('Expected Closed item');
  const removedDetail = await json(
    detail.GET(request('GET'), ctx(removed.id)),
    200,
  );
  const base = {
    teamId: f.team,
    workItemId: item.id,
    expectedMutationVersion: item.mutationVersion,
    targetSprintId: f.sprint,
    placement: { mode: 'end' },
  };
  const post = (overrides: object) =>
    POST(request('POST', '/move', { ...base, ...overrides }));
  expect(
    await json(
      GET(request('GET', `?teamId=${f.team}&piId=${f.pi}&blockedOnly=false`)),
      200,
    ),
  ).toMatchObject({
    team: { id: f.team },
    pi: { id: f.pi },
    sections: expect.arrayContaining([
      expect.objectContaining({ sprintId: f.sprint }),
    ]),
  });
  const bad = (overrides: object) =>
    error(post(overrides), 400, 'VALIDATION_ERROR');
  const conflict = (overrides: object) =>
    error(post(overrides), 409, 'CONFLICT');
  const before = (id: string, version = 0) => ({
    mode: 'before',
    anchorItemId: id,
    expectedAnchorMutationVersion: version,
  });
  await error(
    GET(request('GET', `?teamId=${f.team}&tz=invalid`)),
    400,
    'VALIDATION_ERROR',
  );
  await bad({ placement: { mode: 'before', anchorItemId: anchor.id } });
  await bad({ placement: before(item.id) });
  await bad({ placement: before(other.id) });
  await bad({ today: '2027-01-01' });
  await conflict({ placement: before(anchor.id, 3) });
  await conflict({ placement: before(assigned.id) });
  await conflict({
    targetSprintId: null,
    piId: null,
    placement: before(assigned.id),
  });
  await conflict({
    workItemId: removed.id,
    expectedMutationVersion: removedDetail.mutationVersion,
  });
  await conflict({
    targetSprintId: null,
    placement: before(removed.id, removedDetail.mutationVersion),
  });
  await conflict({
    workItemId: closed.id,
    expectedMutationVersion: closing.workItem.mutationVersion,
  });
  const [externalPi] = await f.db
    .insert(pis)
    .values({
      trainId: f.otherArt,
      name: 'Other PI',
      startDate: '2027-01-18',
      endDate: '2027-01-29',
    })
    .returning();
  const [external] = await f.db
    .insert(iterations)
    .values({
      piId: externalPi!.id,
      name: 'Other Sprint',
      startDate: '2027-01-18',
      endDate: '2027-01-29',
    })
    .returning();
  await bad({ targetSprintId: external!.id });
  await error(
    GET(request('GET', `?teamId=${f.team}&piId=${externalPi!.id}`)),
    400,
    'VALIDATION_ERROR',
  );
  started.team = f.team;
  started.sprint = f.sprint;
  await conflict({});
  started.team = '';
  await f.db
    .update(iterations)
    .set({ recordStatus: 'archived' })
    .where(eq(iterations.id, f.sprint));
  await conflict({});
  await f.db
    .update(iterations)
    .set({ recordStatus: 'active' })
    .where(eq(iterations.id, f.sprint));
  const moved = await json(post({ placement: before(anchor.id) }), 200);
  expect(moved).toMatchObject({
    workItem: { id: item.id, sprintId: f.sprint, piId: f.pi },
    stretchWasReset: false,
  });
  await conflict({});
  await deleteWorkItem(f.db, assigned.id);
  await error(
    post({
      expectedMutationVersion: moved.workItem.mutationVersion,
      targetSprintId: null,
      placement: before(assigned.id),
    }),
    404,
    'NOT_FOUND',
  );
  await error(post({ workItemId: assigned.id }), 404, 'NOT_FOUND');
});

it('uses validated viewer timezone for all Sprint-aware routes and checks the server day at the mutation', async () => {
  vi.setSystemTime(new Date('2027-01-29T18:00:00Z'));
  const story = await createWorkItem(f.db, f.storyInput, workItemToday);
  const query = `?teamId=${f.team}&piId=${f.pi}&tz=Asia/Manila`;
  expect(await json(GET(request('GET', query)), 200)).toMatchObject({
    today: '2027-01-30',
  });
  expect(
    await json(
      draft.GET(request('GET', `?teamId=${f.team}`, undefined, 'Asia/Manila')),
      200,
    ),
  ).toMatchObject({ sprints: [] });
  await error(
    draft.GET(request('GET', `?teamId=${f.team}&tz=invalid`)),
    400,
    'VALIDATION_ERROR',
  );
  await error(
    work.POST(
      request('POST', '?tz=Asia/Manila', {
        ...f.storyInput,
        sprintId: f.sprint,
      }),
    ),
    409,
    'CONFLICT',
  );
  await error(
    detail.PATCH(
      request('PATCH', '', { sprintId: f.sprint }, 'Asia/Manila'),
      ctx(story.id),
    ),
    409,
    'CONFLICT',
  );
  await error(
    POST(
      request('POST', '/move', {
        teamId: f.team,
        workItemId: story.id,
        expectedMutationVersion: story.mutationVersion,
        targetSprintId: f.sprint,
        placement: { mode: 'end' },
        tz: 'Asia/Manila',
      }),
    ),
    409,
    'CONFLICT',
  );
  expect(
    await json(
      detail.GET(request('GET', '?tz=America/Chicago'), ctx(story.id)),
      200,
    ),
  ).toMatchObject({
    pickerOptions: {
      sprints: expect.arrayContaining([
        expect.objectContaining({ id: f.sprint }),
      ]),
    },
  });
  expect(
    await json(
      detail.PATCH(
        request('PATCH', '?tz=America/Chicago', { sprintId: f.sprint }),
        ctx(story.id),
      ),
      200,
    ),
  ).toMatchObject({ sprintId: f.sprint });
  await setLocalOperator(f.db, {
    memberId: f.owner,
    detectedTimeZone: 'Asia/Manila',
  });
  try {
    expect(
      await json(
        GET(request('GET', `?teamId=${f.team}&tz=America/Chicago`)),
        200,
      ),
    ).toMatchObject({ today: '2027-01-30' });
    await error(
      work.POST(
        request('POST', '?tz=America/Chicago', {
          ...f.storyInput,
          sprintId: f.sprint,
        }),
      ),
      409,
      'CONFLICT',
    );
  } finally {
    await unlinkLocalOperator(f.db, { memberId: f.owner });
  }
  vi.setSystemTime(new Date('2027-01-20T12:00:00Z'));
  const stretch = await createWorkItem(
    f.db,
    {
      ...f.storyInput,
      commitmentType: 'stretch',
      stretchReason: 'Risk',
      sprintId: f.sprint,
    },
    workItemToday,
  );
  expect(
    await json(
      transfer.POST(
        request('POST', '', {
          targetTrainId: f.art,
          targetTeamId: f.nextTeam,
          expectedMutationVersion: stretch.mutationVersion,
        }),
        ctx(stretch.id),
      ),
      200,
    ),
  ).toMatchObject({
    sprintId: null,
    commitmentType: 'committed',
    stretchReason: null,
  });
});

it('preserves the DB_UNAVAILABLE envelope and never caches failures', async () => {
  vi.mocked(getCachedDbError).mockReturnValue(
    new FoundationError('migration', 'Unavailable', 'Use backup'),
  );
  try {
    await error(
      GET(request('GET', `?teamId=${f.team}`)),
      503,
      'DB_UNAVAILABLE',
    );
    await error(POST(request('POST', '/move', {})), 503, 'DB_UNAVAILABLE');
  } finally {
    vi.mocked(getCachedDbError).mockReturnValue(undefined);
  }
});

it('preserves viewer-local Sprint choices in lifecycle mutation responses', async () => {
  vi.setSystemTime(new Date('2027-01-29T18:00:00Z'));
  try {
    const story = await createWorkItem(f.db, f.storyInput, workItemToday);
    const context = ctx(story.id);
    const tz = '?tz=America/Chicago';
    const pickerOptions = {
      sprints: expect.arrayContaining([
        expect.objectContaining({ id: f.sprint }),
      ]),
    };
    await error(
      close.POST(request('POST', '?tz=invalid', { force: true }), context),
      400,
      'VALIDATION_ERROR',
    );
    expect(
      await json(
        close.POST(request('POST', tz, { force: true }), context),
        200,
      ),
    ).toMatchObject({ workItem: { pickerOptions } });
    await error(
      reopen.POST(request('POST', tz, undefined, 'Asia/Manila'), context),
      400,
      'VALIDATION_ERROR',
    );
    expect(
      await json(reopen.POST(request('POST', tz), context), 200),
    ).toMatchObject({ pickerOptions });
    expect(
      await json(
        remove.POST(
          request('POST', tz, { reason: 'Not needed anymore' }),
          context,
        ),
        200,
      ),
    ).toMatchObject({ pickerOptions });
    expect(
      await json(
        restore.POST(
          request('POST', '', undefined, 'America/Chicago'),
          context,
        ),
        200,
      ),
    ).toMatchObject({ pickerOptions });
    expect(
      await json(
        duplicate.POST(
          request('POST', tz, { title: 'Timezone copy' }),
          context,
        ),
        201,
      ),
    ).toMatchObject({ pickerOptions });
    const preview = await json(
      changeType.POST(
        request('POST', tz, { targetCategoryId: f.bug, preview: true }),
        context,
      ),
      200,
    );
    const converted = await json(
      changeType.POST(
        request('POST', tz, {
          targetCategoryId: f.bug,
          confirmationToken: preview.confirmationToken,
        }),
        context,
      ),
      200,
    );
    expect(converted).toMatchObject({ pickerOptions });
    expect(
      await json(
        transfer.POST(
          request('POST', tz, {
            targetTrainId: f.art,
            targetTeamId: f.nextTeam,
            expectedMutationVersion: converted.mutationVersion,
          }),
          context,
        ),
        200,
      ),
    ).toMatchObject({ pickerOptions });
  } finally {
    vi.setSystemTime(new Date('2027-01-20T12:00:00Z'));
  }
});
