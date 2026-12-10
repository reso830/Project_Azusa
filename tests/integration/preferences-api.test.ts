import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import * as preferences from '@/app/api/preferences/route';
import * as operator from '@/app/api/preferences/operator/route';
import * as profile from '@/app/api/preferences/profile/route';
import {
  FoundationError,
  getCachedDbError,
  getDbContext,
} from '@/persistence/client';
import { locations, members, teams, trains } from '@/persistence/schema';

vi.mock(import('@/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));

const memberId = crypto.randomUUID();
const otherMemberId = crypto.randomUUID();
const missingId = crypto.randomUUID();
const archivedTeamId = crypto.randomUUID();
let client: PGlite;
let db: PgliteDatabase & { $client: PGlite };

beforeAll(async () => {
  client = new PGlite();
  db = drizzle(client);
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  const locationId = crypto.randomUUID();
  const trainId = crypto.randomUUID();
  await db.insert(locations).values({
    id: locationId,
    code: 'PH',
    name: 'Philippines',
    countryCode: 'PH',
    timeZone: 'Asia/Manila',
    calendarSource: 'Philippines',
  });
  await db.insert(trains).values({ id: trainId, name: 'Payments' });
  await db.insert(teams).values({
    id: archivedTeamId,
    trainId,
    name: 'Archived',
    recordStatus: 'archived',
  });
  await db.insert(members).values([
    {
      id: memberId,
      locationId,
      fullName: 'Sam Morales',
      initials: 'SM',
      role: 'SM',
    },
    {
      id: otherMemberId,
      locationId,
      fullName: 'Alex Santos',
      initials: 'AS',
      role: 'PO',
      recordStatus: 'archived',
    },
  ]);
}, 30000);

beforeEach(() => {
  vi.resetAllMocks();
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

afterAll(async () => {
  await client?.close();
});

function request(method: string, suffix = '', body?: unknown) {
  return new Request(`http://127.0.0.1/api/preferences${suffix}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('content-type')).toMatch(/^application\/json\b/);
  return response.json();
}

async function expectError(response: Response, status: number, code: string) {
  expect(await json(response, status)).toEqual({
    error: { code, message: expect.any(String), details: expect.any(Array) },
  });
}

it('rejects invalid queries and bodies before opening the database', async () => {
  const badRequests = [
    await preferences.GET(request('GET', '?memberId=forbidden')),
    await operator.PUT(
      new Request('http://127.0.0.1/api/preferences/operator', {
        method: 'PUT',
        body: '{',
      }),
    ),
    await operator.PUT(
      request('PUT', '/operator', { memberId: 'invalid-uuid' }),
    ),
    await operator.DELETE(request('DELETE', '/operator', {})),
    await operator.DELETE(
      request('DELETE', '/operator?unexpected=1', { memberId }),
    ),
    await profile.PATCH(
      request('PATCH', '/profile', {
        memberId,
        fullName: 'Sam',
        role: 'Admin',
        fteFactor: 1,
      }),
    ),
    await profile.PATCH(
      request('PATCH', '/profile', { memberId, initials: 'ßßß' }),
    ),
    ...(await Promise.all(
      [
        { homeTimeZone: '+05:30' },
        { additionalTimeZones: ['Etc/GMT+5'] },
        { additionalTimeZones: ['UTC', 'Asia/Kolkata', 'America/Chicago'] },
        { startupScreen: 'iteration' },
      ].map((patch) =>
        preferences.PATCH(request('PATCH', '', { memberId, ...patch })),
      ),
    )),
  ];
  for (const result of badRequests)
    await expectError(result, 400, 'VALIDATION_ERROR');
  expect(getDbContext).not.toHaveBeenCalled();
});

it('serves the same state shape across read, binding, edits, and unlink', async () => {
  const sam = {
    id: memberId,
    fullName: 'Sam Morales',
    nickname: '',
    initials: 'SM',
    avatarColor: '#2F62C8',
    role: 'SM',
  };
  const unlinked = await json(await preferences.GET(request('GET')), 200);
  expect(unlinked).toEqual({
    status: 'unlinked',
    archivedMemberName: null,
    activeMember: null,
    teamDetails: null,
    preferences: null,
    selectableMembers: [{ ...sam, teamName: null, trainName: null }],
    supportedTimeZones: expect.arrayContaining(['UTC', 'Asia/Manila']),
  });
  await expectError(
    await profile.PATCH(
      request('PATCH', '/profile', { memberId, initials: 'SM' }),
    ),
    409,
    'CONFLICT',
  );
  await expectError(
    await operator.PUT(request('PUT', '/operator', { memberId: missingId })),
    404,
    'NOT_FOUND',
  );
  await expectError(
    await operator.PUT(
      request('PUT', '/operator', { memberId: otherMemberId }),
    ),
    409,
    'CONFLICT',
  );
  const linked = await json(
    await operator.PUT(
      request('PUT', '/operator', {
        memberId,
        detectedTimeZone: 'Asia/Manila',
      }),
    ),
    200,
  );
  expect(linked).toEqual({
    ...unlinked,
    status: 'active',
    activeMember: sam,
    teamDetails: {
      role: 'Scrum Master',
      teamId: null,
      teamName: null,
      trainId: null,
      trainName: null,
      locationCode: 'PH',
      locationName: 'Philippines',
    },
    preferences: {
      homeTimeZone: 'Asia/Manila',
      additionalTimeZones: [],
      weekStartsOn: 'monday',
      startupScreen: 'capacity',
      resolvedStartupHref: '/capacity',
      defaultTeamId: null,
      defaultTrainId: null,
      defaultTeamStatus: 'none',
    },
  });
  expect(
    await json(
      await operator.PUT(request('PUT', '/operator', { memberId })),
      200,
    ),
  ).toEqual(linked);
  await db
    .update(members)
    .set({ recordStatus: 'active' })
    .where(eq(members.id, otherMemberId));
  await expectError(
    await operator.PUT(
      request('PUT', '/operator', { memberId: otherMemberId }),
    ),
    409,
    'CONFLICT',
  );
  await expectError(
    await preferences.PATCH(
      request('PATCH', '', { memberId: otherMemberId, weekStartsOn: 'sunday' }),
    ),
    409,
    'CONFLICT',
  );
  await expectError(
    await preferences.PATCH(
      request('PATCH', '', { memberId, defaultTeamId: missingId }),
    ),
    404,
    'NOT_FOUND',
  );
  await expectError(
    await preferences.PATCH(
      request('PATCH', '', { memberId, defaultTeamId: archivedTeamId }),
    ),
    409,
    'CONFLICT',
  );
  const named = await json(
    await profile.PATCH(
      request('PATCH', '/profile', { memberId, initials: 'smm' }),
    ),
    200,
  );
  expect(named).toMatchObject({
    activeMember: { ...sam, initials: 'SMM' },
    preferences: linked.preferences,
  });
  const changed = await json(
    await preferences.PATCH(
      request('PATCH', '', {
        memberId,
        additionalTimeZones: ['US/Eastern'],
        startupScreen: 'calendar',
      }),
    ),
    200,
  );
  expect(changed).toEqual({
    ...named,
    preferences: {
      ...linked.preferences,
      additionalTimeZones: ['America/New_York'],
      startupScreen: 'calendar',
      resolvedStartupHref: '/calendar',
    },
  });
  await expectError(
    await preferences.PATCH(
      request('PATCH', '', { memberId, homeTimeZone: 'America/New_York' }),
    ),
    400,
    'VALIDATION_ERROR',
  );
  expect(await json(await preferences.GET(request('GET')), 200)).toEqual(
    changed,
  );
  const released = await json(
    await operator.DELETE(request('DELETE', '/operator', { memberId })),
    200,
  );
  expect(released).toEqual({
    ...changed,
    status: 'unlinked',
    activeMember: null,
    teamDetails: null,
    preferences: null,
  });
  expect(
    await json(
      await operator.DELETE(request('DELETE', '/operator', { memberId })),
      200,
    ),
  ).toEqual(released);
  const replacement = await json(
    await operator.PUT(
      request('PUT', '/operator', { memberId: otherMemberId }),
    ),
    200,
  );
  await expectError(
    await operator.DELETE(request('DELETE', '/operator', { memberId })),
    409,
    'CONFLICT',
  );
  expect(await json(await preferences.GET(request('GET')), 200)).toEqual(
    replacement,
  );
});

it('returns the shared no-store database-unavailable envelope', async () => {
  const recoveryHint = 'Restore a verified backup.';
  vi.mocked(getCachedDbError).mockReturnValue(
    new FoundationError('migration', 'A migration failed.', recoveryHint),
  );
  for (const response of [
    await preferences.GET(request('GET')),
    await operator.PUT(request('PUT', '/operator', { memberId })),
  ]) {
    expect(await json(response, 503)).toEqual({
      error: {
        code: 'DB_UNAVAILABLE',
        message: 'The organization database is unavailable.',
        details: [{ stage: 'migration', recoveryHint }],
      },
    });
  }
  expect(getDbContext).not.toHaveBeenCalled();
});
