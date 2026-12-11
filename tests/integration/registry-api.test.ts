import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import * as list from '@/app/api/registry/route';
import * as projects from '@/app/api/registry/projects/route';
import * as project from '@/app/api/registry/projects/[id]/route';
import * as features from '@/app/api/registry/features/route';
import * as feature from '@/app/api/registry/features/[id]/route';
import * as estimates from '@/app/api/registry/features/[id]/estimates/route';
import {
  FoundationError,
  getCachedDbError,
  getDbContext,
} from '@/persistence/client';
import { pis, teams, trains } from '@/persistence/schema';

vi.mock(import('@/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));

const id = (n: number) =>
  `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [artA, artB, teamA, teamB, archivedTeam, piA, piB, missing] = [
  id(1),
  id(2),
  id(3),
  id(4),
  id(5),
  id(6),
  id(7),
  id(8),
] as const;
const archivedPi = id(9);
let root: string;
let client: PGlite;
let db: PgliteDatabase & { $client: PGlite };

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'azusa-registry-api-'));
  client = new PGlite(root);
  db = drizzle(client);
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  await db.insert(trains).values([
    { id: artA, name: 'Payments' },
    { id: artB, name: 'Platform' },
  ]);
  await db.insert(teams).values([
    { id: teamA, trainId: artA, name: 'Palawan' },
    { id: teamB, trainId: artB, name: 'Bohol' },
    {
      id: archivedTeam,
      trainId: artA,
      name: 'Archive',
      recordStatus: 'archived',
    },
  ]);
  await db.insert(pis).values([
    {
      id: piA,
      trainId: artA,
      name: 'PI 1',
      startDate: '2027-02-08',
      endDate: '2027-02-19',
    },
    {
      id: piB,
      trainId: artB,
      name: 'PI 1',
      startDate: '2027-02-08',
      endDate: '2027-02-19',
    },
    {
      id: archivedPi,
      trainId: artA,
      name: 'Archived PI',
      startDate: '2027-03-01',
      endDate: '2027-03-12',
      recordStatus: 'archived',
    },
  ]);
}, 30000);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getDbContext).mockResolvedValue({
    client,
    db,
    dbDir: root,
    backupDir: '',
    migrationsFolder: '',
    release: async () => {},
    startupBackup: { trigger: 'skipped_cold_start' },
  });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await client?.close();
  if (root) await rm(root, { recursive: true, force: true });
});

function request(method: string, suffix = '', body?: unknown) {
  return new Request(`http://127.0.0.1/api/registry${suffix}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function json(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('content-type')).toMatch(/^application\/json\b/);
  return response.json();
}

async function failure(response: Response, status: number, code: string) {
  expect(await json(response, status)).toEqual({
    error: { code, message: expect.any(String), details: expect.any(Array) },
  });
}

it('serves all nine registry operations with strict, ART-scoped response contracts', async () => {
  vi.stubEnv('AZUSA_ACTOR_ID', 'registry-tester');
  const projectInput = {
    trainId: artA,
    name: 'Saved Payments',
    color: '#2f62c8',
  };
  const created = (
    await json(
      await projects.POST(request('POST', '/projects', projectInput)),
      201,
    )
  ).project;
  expect(created).toEqual({
    id: expect.any(String),
    trainId: artA,
    name: 'Saved Payments',
    description: null,
    color: '#2F62C8',
    featureCount: 0,
    participatingTeams: [],
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
    createdBy: 'registry-tester',
    updatedBy: 'registry-tester',
  });
  const other = (
    await json(
      await projects.POST(
        request('POST', '/projects', { ...projectInput, trainId: artB }),
      ),
      201,
    )
  ).project;
  const projectContext = context(created.id);
  const featureInput = {
    projectId: created.id,
    name: 'Saved cards',
    owningTeamId: teamA,
    piId: piA,
    colorToken: 'sky',
  };
  const saved = (
    await json(
      await features.POST(
        request('POST', '/features', {
          ...featureInput,
          initialEstimate: { value: 0.29, unit: 'days' },
        }),
      ),
      201,
    )
  ).feature;
  const featureContext = context(saved.id);
  expect(saved).toEqual({
    id: expect.any(String),
    trainId: artA,
    ...featureInput,
    projectName: 'Saved Payments',
    projectColor: '#2F62C8',
    owningTeamName: 'Palawan',
    owningTeamStatus: 'active',
    piName: 'PI 1',
    piStatus: 'active',
    featureKey: 'F-1',
    description: null,
    targetDate: null,
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
    createdBy: 'registry-tester',
    updatedBy: 'registry-tester',
    estimateRevisionCount: 1,
    currentEstimate: {
      id: expect.any(String),
      revisionNumber: 1,
      estimateValue: 0.29,
      estimateUnit: 'days',
      note: null,
      createdAt: expect.any(String),
      createdBy: 'registry-tester',
    },
    estimateHistory: [saved.currentEstimate],
  });
  const view = await json(
    await list.GET(request('GET', `?trainId=${artA}`)),
    200,
  );
  const { estimateHistory, ...summary } = saved;
  expect(view).toEqual({
    trains: [
      { id: artA, name: 'Payments', recordStatus: 'active' },
      { id: artB, name: 'Platform', recordStatus: 'active' },
    ],
    selectedTrainId: artA,
    teams: [{ id: teamA, name: 'Palawan', recordStatus: 'active' }],
    pis: [
      {
        id: piA,
        name: 'PI 1',
        startDate: '2027-02-08',
        endDate: '2027-02-19',
        lifecycleStatus: 'planning',
        recordStatus: 'active',
      },
    ],
    projects: [
      {
        ...created,
        featureCount: 1,
        participatingTeams: [
          { id: teamA, name: 'Palawan', recordStatus: 'active' },
        ],
      },
    ],
    features: [summary],
  });
  expect(
    await json(await feature.GET(request('GET'), featureContext), 200),
  ).toEqual({ feature: saved });

  expect(
    (
      await json(
        await project.PATCH(
          request('PATCH', '', { name: 'Payments v2' }),
          projectContext,
        ),
        200,
      )
    ).project,
  ).toMatchObject({ id: created.id, name: 'Payments v2', trainId: artA });
  expect(
    (
      await json(
        await feature.PATCH(
          request('PATCH', '', { featureKey: 'PAY-1' }),
          featureContext,
        ),
        200,
      )
    ).feature,
  ).toMatchObject({
    id: saved.id,
    featureKey: 'PAY-1',
    projectName: 'Payments v2',
  });
  for (const [index, value] of [1.1, 1.13, 4.35].entries()) {
    const revision = await json(
      await estimates.POST(
        request('POST', '', { value, unit: 'weeks' }),
        featureContext,
      ),
      201,
    );
    expect(revision.revision).toMatchObject({
      revisionNumber: index + 2,
      estimateValue: value,
      estimateUnit: 'weeks',
    });
    expect(revision.feature.currentEstimate).toEqual(revision.revision);
    expect(revision.feature.estimateHistory[0]).toEqual(estimateHistory[0]);
  }

  for (const response of [
    await feature.PATCH(
      request('PATCH', '', {
        projectId: other.id,
        owningTeamId: teamB,
        piId: piB,
      }),
      featureContext,
    ),
    await features.POST(request('POST', '', { ...featureInput, piId: piB })),
    await features.POST(
      request('POST', '', { ...featureInput, targetDate: '2027-02-30' }),
    ),
    await features.POST(request('POST', '', { ...featureInput, priority: 1 })),
    await projects.POST(
      request('POST', '', { ...projectInput, createdBy: 'spoof' }),
    ),
    await project.PATCH(
      request('PATCH', '', { trainId: artB }),
      projectContext,
    ),
    await estimates.POST(
      request('POST', '', { value: 1.000000000001, unit: 'days' }),
      featureContext,
    ),
    await estimates.POST(
      request('POST', '', { value: 1, unit: 'hours' }),
      featureContext,
    ),
  ])
    await failure(response, 400, 'VALIDATION_ERROR');
  for (const response of [
    await list.GET(request('GET', `?trainId=${missing}`)),
    await feature.GET(request('GET'), context(missing)),
    await project.DELETE(request('DELETE'), context(missing)),
    await features.POST(
      request('POST', '', { ...featureInput, owningTeamId: missing }),
    ),
  ])
    await failure(response, 404, 'NOT_FOUND');
  for (const response of [
    await projects.POST(
      request('POST', '', {
        ...projectInput,
        name: ' saved payments ',
        trainId: artB,
      }),
    ),
    await features.POST(
      request('POST', '', { ...featureInput, featureKey: ' pay-1 ' }),
    ),
    await features.POST(
      request('POST', '', { ...featureInput, owningTeamId: archivedTeam }),
    ),
    await project.DELETE(request('DELETE'), projectContext),
  ])
    await failure(response, 409, 'CONFLICT');

  for (const response of [
    await features.POST(
      request('POST', '', { ...featureInput, piId: archivedPi }),
    ),
    await feature.PATCH(
      request('PATCH', '', { piId: archivedPi }),
      featureContext,
    ),
  ]) {
    expect(await json(response, 409)).toEqual({
      error: { code: 'CONFLICT', message: 'PI is archived.', details: [] },
    });
  }

  await db
    .update(trains)
    .set({ recordStatus: 'archived' })
    .where(eq(trains.id, artA));
  try {
    for (const response of [
      await list.GET(request('GET', `?trainId=${artA}`)),
      await feature.GET(request('GET'), featureContext),
      await project.DELETE(request('DELETE'), projectContext),
      await feature.DELETE(request('DELETE'), featureContext),
      await projects.POST(
        request('POST', '', { ...projectInput, name: 'Archived entry' }),
      ),
      await project.PATCH(
        request('PATCH', '', { name: 'Archived entry' }),
        projectContext,
      ),
      await features.POST(request('POST', '', featureInput)),
      await feature.PATCH(
        request('PATCH', '', { name: 'Archived entry' }),
        featureContext,
      ),
      await estimates.POST(
        request('POST', '', { value: 15, unit: 'days' }),
        featureContext,
      ),
    ])
      await failure(response, 409, 'CONFLICT');
  } finally {
    await db
      .update(trains)
      .set({ recordStatus: 'active' })
      .where(eq(trains.id, artA));
    vi.unstubAllEnvs();
  }
  expect(
    await json(await feature.DELETE(request('DELETE'), featureContext), 200),
  ).toEqual({ deletedId: saved.id });
  expect(
    await json(await project.DELETE(request('DELETE'), projectContext), 200),
  ).toEqual({ deletedId: created.id });
});

it('validates requests before opening the database and reports an unavailable database', async () => {
  for (const response of [
    await list.GET(request('GET', `?trainId=${artA}&trainId=${artA}`)),
    await list.GET(request('GET', '?unknown=1')),
    await projects.POST(
      new Request('http://127.0.0.1/api/registry/projects', {
        method: 'POST',
        body: '{',
      }),
    ),
    await feature.GET(request('GET'), context('invalid')),
    await project.DELETE(request('DELETE', '?unexpected=1'), context(missing)),
  ])
    await failure(response, 400, 'VALIDATION_ERROR');
  expect(getDbContext).not.toHaveBeenCalled();
  vi.mocked(getCachedDbError).mockReturnValue(
    new FoundationError('init', 'Database unavailable', 'Retry startup.'),
  );
  await failure(await list.GET(request('GET')), 503, 'DB_UNAVAILABLE');
  expect(getDbContext).not.toHaveBeenCalled();
});
