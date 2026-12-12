import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { GET as about } from '@/app/api/about/route';
import { GET as backupData } from '@/app/api/settings/backup-data/route';
import * as defaults from '@/app/api/settings/team-defaults/route';
import { PATCH as capacitySettings } from '@/app/api/capacity/team-settings/route';
import { POST as acknowledge } from '@/app/api/capacity/review-acknowledge/route';
import { POST as bulkApply } from '@/app/api/capacity/overhead-deductions/bulk/route';
import { getFoundationHealth } from '@/application/health/health-service';
import {
  FoundationError,
  getCachedDbError,
  getDbContext,
} from '@/persistence/client';
import {
  categories,
  iterations,
  locations,
  members,
  memberTeamAssignments,
  overheadDeductions,
  pis,
  teamCategoryDefaults,
  teamPiCapacityReviews,
  teams,
  trains,
} from '@/persistence/schema';
import { APP_VERSION } from '@/persistence/version';

vi.mock(import('../../src/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));
vi.mock(import('../../src/application/health/health-service'), () => ({
  getFoundationHealth: vi.fn(),
}));

let client: PGlite;
let db: PgliteDatabase & { $client: PGlite };
let root: string;

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'azusa-settings-routes-'));
  client = new PGlite();
  db = drizzle(client);
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
}, 30000);

afterAll(async () => {
  try {
    await client?.close();
  } finally {
    if (root) await rm(root, { recursive: true, force: true });
  }
});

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

function request(method: string, path: string, body?: unknown) {
  return new Request(`http://127.0.0.1/api/${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('content-type')).toContain('application/json');
  return response.json();
}

async function expectError(response: Response, status: number, code: string) {
  expect(await json(response, status)).toEqual({
    error: { code, message: expect.any(String), details: expect.any(Array) },
  });
}

async function fixture() {
  const [train] = await db
    .insert(trains)
    .values({ name: crypto.randomUUID() })
    .returning();
  const trainId = train!.id;
  const [team] = await db
    .insert(teams)
    .values({ trainId, name: 'Palawan' })
    .returning();
  const [pi] = await db
    .insert(pis)
    .values({
      trainId,
      name: 'PI',
      startDate: '2027-01-04',
      endDate: '2027-01-15',
    })
    .returning();
  const [dev, overhead] = await db
    .insert(categories)
    .values([
      {
        trainId,
        name: 'Development',
        shortLabel: 'DEV',
        color: '#123456',
        kind: 'development',
        semanticRole: 'standard',
        defaultPct: 100,
      },
      {
        trainId,
        name: 'Training',
        shortLabel: 'TR',
        color: '#00B0F0',
        kind: 'overhead',
      },
    ])
    .returning();
  return {
    teamId: team!.id,
    piId: pi!.id,
    devId: dev!.id,
    overheadId: overhead!.id,
  };
}

it('gets and patches Team defaults, including through the compatibility endpoint', async () => {
  const { teamId, devId, overheadId } = await fixture();
  const get = () =>
    defaults.GET(request('GET', `settings/team-defaults?teamId=${teamId}`));
  const patch = (body: unknown) =>
    defaults.PATCH(request('PATCH', 'settings/team-defaults', body));
  const initial = await json(await get(), 200);
  expect(initial).toMatchObject({
    team: { id: teamId, dailyStandupMinutes: 15, deductionMode: 'fixed_hours' },
    allocationDefaults: {
      isValid: true,
      rows: [{ categoryId: devId, effectivePct: 100, source: 'art_default' }],
    },
    overheadDefaults: [
      { categoryId: overheadId, fixedHoursValue: null, percentValue: null },
    ],
  });
  expect(
    await db.$count(
      teamCategoryDefaults,
      eq(teamCategoryDefaults.teamId, teamId),
    ),
  ).toBe(0);
  for (const input of [
    { teamId, dailyStandupMinutes: 5 },
    { teamId, actor: 'local:injected' },
    { teamId, allocationOverrides: [{ categoryId: devId, overridePct: 95 }] },
  ])
    await expectError(await patch(input), 400, 'VALIDATION_ERROR');
  expect(await json(await get(), 200)).toEqual(initial);
  const overhead = {
    categoryId: overheadId,
    fixedHoursValue: 4.25,
    percentValue: 8,
  };
  const updated = await json(
    await patch({
      teamId,
      dailyStandupMinutes: 0,
      overheadDefaults: [overhead],
      allocationOverrides: [{ categoryId: devId, overridePct: 100 }],
    }),
    200,
  );
  expect(updated.team.dailyStandupMinutes).toBe(0);
  expect(updated.overheadDefaults).toContainEqual(
    expect.objectContaining(overhead),
  );
  expect(updated.allocationDefaults.rows[0].source).toBe('team_override');
  expect(
    await json(
      await capacitySettings(
        request('PATCH', 'capacity/team-settings', {
          teamId,
          deductionMode: 'percent',
        }),
      ),
      200,
    ),
  ).toMatchObject({ team: { id: teamId, deductionMode: 'percent' } });
  expect(await json(await get(), 200)).toMatchObject({
    team: { deductionMode: 'percent', dailyStandupMinutes: 0 },
    overheadDefaults: [overhead],
  });
  await expectError(
    await defaults.GET(
      request('GET', `settings/team-defaults?teamId=${crypto.randomUUID()}`),
    ),
    404,
    'NOT_FOUND',
  );
  await db
    .update(teams)
    .set({ recordStatus: 'archived' })
    .where(eq(teams.id, teamId));
  await expectError(
    await patch({ teamId, dailyStandupMinutes: 15 }),
    409,
    'CONFLICT',
  );
});

it('acknowledges a review once, handles a missing review, and rejects missing Teams or PIs', async () => {
  const { teamId, piId } = await fixture();
  const input = { teamId, piId };
  const post = (body: unknown) =>
    acknowledge(request('POST', 'capacity/review-acknowledge', body));
  const scope = and(
    eq(teamPiCapacityReviews.teamId, teamId),
    eq(teamPiCapacityReviews.piId, piId),
  );
  expect(await json(await post(input), 200)).toEqual({
    ...input,
    acknowledged: false,
    dismissedAt: null,
  });
  expect(await db.$count(teamPiCapacityReviews, scope)).toBe(0);
  await db
    .insert(teamPiCapacityReviews)
    .values({ ...input, reviewKind: 'post_fte_general_work' });
  const result = await json(await post(input), 200);
  expect(result).toEqual({
    ...input,
    acknowledged: true,
    dismissedAt: expect.any(String),
  });
  expect(await json(await post(input), 200)).toEqual(result);
  const [saved] = await db.select().from(teamPiCapacityReviews).where(scope);
  expect(saved?.dismissedAt?.toISOString()).toBe(result.dismissedAt);
  await expectError(
    await post({ ...input, teamId: crypto.randomUUID() }),
    404,
    'NOT_FOUND',
  );
  await expectError(
    await post({ ...input, piId: crypto.randomUUID() }),
    404,
    'NOT_FOUND',
  );
  await expectError(
    await post({ ...input, unknown: true }),
    400,
    'VALIDATION_ERROR',
  );
});

it('returns the persisted bulk overhead apply and clear counts and rejects a mode mismatch', async () => {
  const { teamId, piId, overheadId } = await fixture();
  await db.insert(iterations).values({
    piId,
    name: 'Sprint',
    startDate: '2027-01-04',
    endDate: '2027-01-15',
  });
  const [location] = await db
    .insert(locations)
    .values({
      name: 'Test location',
      code: crypto.randomUUID(),
      countryCode: 'PH',
      timeZone: 'Asia/Manila',
      calendarSource: 'Library',
    })
    .returning();
  const [member] = await db
    .insert(members)
    .values({
      locationId: location!.id,
      fullName: 'Capacity member',
      initials: 'CM',
      role: 'Team member',
    })
    .returning();
  await db
    .insert(memberTeamAssignments)
    .values({ memberId: member!.id, teamId, startDate: '2027-01-04' });
  const input = {
    teamId,
    piId,
    mode: 'fixed_hours',
    entries: [{ categoryId: overheadId, value: 4 }],
  };
  const post = (body: unknown) =>
    bulkApply(request('POST', 'capacity/overhead-deductions/bulk', body));
  await expectError(await post({ ...input, mode: 'percent' }), 409, 'CONFLICT');
  expect(await json(await post(input), 200)).toEqual({
    teamId,
    piId,
    mode: 'fixed_hours',
    appliedCount: 1,
    clearedCount: 0,
  });
  const scope = eq(overheadDeductions.teamId, teamId);
  expect(
    await db
      .select({ hours: overheadDeductions.deductedHours })
      .from(overheadDeductions)
      .where(scope),
  ).toEqual([{ hours: 4 }]);
  expect(
    await json(
      await post({ ...input, entries: [{ categoryId: overheadId, value: 0 }] }),
      200,
    ),
  ).toEqual({
    teamId,
    piId,
    mode: 'fixed_hours',
    appliedCount: 0,
    clearedCount: 1,
  });
  expect(await db.$count(overheadDeductions, scope)).toBe(0);
});

it('serves Backup and Data and About on a health problem and returns 503 for an unexpected failure', async () => {
  const dbDir = path.join(root, 'active database');
  const backupDir = path.join(root, 'backups');
  const healthy = {
    status: 'healthy' as const,
    checkedAt: '2027-01-04T00:00:00.000Z',
    actor: 'local:sm',
    database: { initialized: true, dbDir, pgVersion: '17', metadataCount: 2 },
    migrations: {
      applied: true,
      count: 7,
      latestTag: '0006_sprint_archive',
    },
    backup: {
      backupDir,
      lastBackupId: null,
      lastBackupAt: null,
      lastBackupTrigger: null,
      startupBackupTrigger: 'skipped_daily_exists' as const,
      backupCount: 0,
      retentionLimit: 10 as const,
    },
    latestDiagnostic: null,
    errors: [],
  };
  vi.mocked(getFoundationHealth).mockResolvedValue(healthy);
  const readBackups = () => backupData(request('GET', 'settings/backup-data'));
  const readAbout = () => about(request('GET', 'about'));
  expect(await json(await readBackups(), 200)).toEqual({
    database: {
      status: 'healthy',
      location: dbDir,
      schemaVersion: healthy.migrations.latestTag,
      lastCheckedAt: healthy.checkedAt,
      issue: null,
      nextSteps: null,
    },
    backupDirectory: backupDir,
    startupBackupTrigger: 'skipped_daily_exists',
    backups: [],
    retention: { maxAutomatic: 10, automaticCount: 0, manualCount: 0 },
    cliCommands: {
      backup: 'npm run db:backup',
      verifyRestore: 'npm run db:restore -- --from latest',
      activeRestore: `npm run db:restore -- --from <backup-id> --to "${dbDir}" --force-overwrite-active`,
    },
  });
  const failure = {
    stage: 'init' as const,
    message: 'Database cannot open.',
    recoveryHint: 'Restore a verified backup.',
  };
  vi.mocked(getCachedDbError).mockReturnValue(
    new FoundationError(failure.stage, failure.message, failure.recoveryHint),
  );
  vi.mocked(getFoundationHealth).mockResolvedValue({
    ...healthy,
    status: 'error',
    errors: [failure],
  });
  expect(await json(await readBackups(), 200)).toMatchObject({
    database: {
      status: 'problem_found',
      issue: failure.message,
      nextSteps: failure.recoveryHint,
    },
  });
  vi.stubEnv('AZUSA_NEXT_DIST_DIR', root);
  try {
    expect(await json(await readAbout(), 200)).toMatchObject({
      buildId: 'development',
    });
    await writeFile(path.join(root, 'BUILD_ID'), 'isolated-build\n');
    expect(await json(await readAbout(), 200)).toEqual({
      appVersion: APP_VERSION,
      buildId: 'isolated-build',
      tagline: 'SAFe planning for Scrum Masters',
      databasePath: dbDir,
      lastBackup: null,
    });
  } finally {
    vi.unstubAllEnvs();
  }
  expect(getDbContext).not.toHaveBeenCalled();
  expect(getCachedDbError).not.toHaveBeenCalled();

  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    vi.mocked(getFoundationHealth).mockRejectedValue(
      new Error('Unexpected filesystem error'),
    );
    for (const read of [readBackups, readAbout])
      expect(await json(await read(), 503)).toEqual({
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'The request could not be completed.',
          details: [],
        },
      });
  } finally {
    log.mockRestore();
  }
});

it('validates Settings requests before opening the database and maps database failures to the new envelope', async () => {
  const teamId = crypto.randomUUID();
  const piId = crypto.randomUUID();
  for (const response of [
    about(request('GET', 'about?actor=local:injected')),
    backupData(request('GET', 'settings/backup-data?unexpected=true')),
    defaults.GET(
      request(
        'GET',
        `settings/team-defaults?teamId=${teamId}&teamId=${teamId}`,
      ),
    ),
    defaults.GET(request('GET', 'settings/team-defaults?teamId=invalid')),
    defaults.PATCH(
      request('PATCH', 'settings/team-defaults', { teamId, arbitrary: true }),
    ),
    capacitySettings(
      request('PATCH', 'capacity/team-settings', {
        teamId,
        hoursPerDay: 8,
        updatedBy: 'local:injected',
      }),
    ),
    acknowledge(
      request('POST', 'capacity/review-acknowledge', {
        teamId,
        piId,
        actor: 'local:injected',
      }),
    ),
  ])
    await expectError(await response, 400, 'VALIDATION_ERROR');
  expect(getDbContext).not.toHaveBeenCalled();
  expect(getFoundationHealth).not.toHaveBeenCalled();

  vi.mocked(getCachedDbError).mockReturnValue(
    new FoundationError('init', 'Unavailable', 'Check the active database.'),
  );
  for (const response of [
    defaults.GET(request('GET', `settings/team-defaults?teamId=${teamId}`)),
    defaults.PATCH(
      request('PATCH', 'settings/team-defaults', {
        teamId,
        dailyStandupMinutes: 15,
      }),
    ),
    capacitySettings(
      request('PATCH', 'capacity/team-settings', { teamId, hoursPerDay: 8 }),
    ),
    acknowledge(
      request('POST', 'capacity/review-acknowledge', { teamId, piId }),
    ),
  ]) {
    expect(await json(await response, 503)).toEqual({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'The organization database is unavailable.',
        details: [
          { stage: 'init', recoveryHint: 'Check the active database.' },
        ],
      },
    });
  }
  expect(getDbContext).not.toHaveBeenCalled();
});
