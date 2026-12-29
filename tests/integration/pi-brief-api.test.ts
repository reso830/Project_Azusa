import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';
import { GET as brief } from '@/app/api/pi-brief/route';
import { POST as addVote } from '@/app/api/pi-brief/confidence-votes/route';
import { POST as addObjective } from '@/app/api/pi-brief/objectives/route';
import {
  DELETE as deleteObjective,
  PATCH as editObjective,
} from '@/app/api/pi-brief/objectives/[id]/route';
import { GET as candidates } from '@/app/api/pi-brief/risk-link-candidates/route';
import { POST as addRisk } from '@/app/api/pi-brief/risks/route';
import {
  DELETE as deleteRisk,
  PATCH as editRisk,
} from '@/app/api/pi-brief/risks/[id]/route';
import { POST as addComment } from '@/app/api/pi-brief/vote-comments/route';
import { DELETE as deleteFeature } from '@/app/api/registry/features/[id]/route';
import { GET as impact } from '@/app/api/registry/features/[id]/impact/route';
import {
  DELETE as deleteItem,
  GET as readItem,
} from '@/app/api/work-items/[id]/route';
import { POST as moveTeam } from '@/app/api/work-items/[id]/move-team/route';
import { updateWorkItem } from '@/application/work-items/work-item-service';
import { FoundationError, getDbContext } from '@/persistence/client';
import { pis } from '@/persistence/schema';
import {
  briefClock,
  createBriefFixture,
  type BriefFixture,
} from '../support/pi-brief-fixture';

vi.mock(import('../../src/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));

const client = new PGlite();
const db = drizzle(client);
let f: BriefFixture;
beforeAll(async () => {
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  f = await createBriefFixture(db);
}, 60_000);
afterAll(() => client.close());
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(briefClock.today + 'T12:00:00Z'));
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
const get = (query: Record<string, string> = {}) =>
  new Request('http://localhost/api?' + new URLSearchParams(query));
const send = (method: string, body?: unknown) =>
  new Request('http://localhost/api', { method, body: JSON.stringify(body) });
async function check(result: Promise<Response>, status = 200) {
  const response = await result;
  const json = await response.json();
  expect(response.status, JSON.stringify(json.error)).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  return json;
}
const missing = crypto.randomUUID();
const version = { expectedMutationVersion: 1 };
const confirmed = { ...version, confirmed: true };
const objectiveBody = () => ({
  ...f.scope,
  text: 'Objective',
  commitment: 'committed',
  bvPlanned: 5,
});
const counts = { 1: 0, 2: 0, 3: 2, 4: 5, 5: 1 };

it('serves the brief and validates its query', async () => {
  const view = await check(brief(get({ ...f.scope, tz: 'Asia/Manila' })));
  expect(Object.keys(view).sort()).toEqual([
    'capacity',
    'confidenceVote',
    'context',
    'dependencies',
    'features',
    'objectives',
    'risks',
  ]);
  await check(brief(get({ teamId: f.team.id })), 400);
  await check(brief(get({ ...f.scope, extra: '1' })), 400);
  await check(brief(get({ ...f.scope, tz: 'Nowhere' })), 400);
  await check(brief(get({ ...f.scope, teamId: missing })), 404);
  const other = await createBriefFixture(db);
  await check(brief(get({ ...f.scope, piId: other.pi.id })), 409);
});

it('covers the objective routes', async () => {
  const { objective } = await check(
    addObjective(send('POST', objectiveBody())),
    201,
  );
  await check(
    addObjective(send('POST', { ...objectiveBody(), bvPlanned: 11 })),
    400,
  );
  await check(
    addObjective(send('POST', { ...objectiveBody(), teamId: missing })),
    404,
  );
  const patch = (body: object, id = objective.id) =>
    editObjective(send('PATCH', body), ctx(id));
  expect(await check(patch({ ...version, bvPlanned: 6 }))).toMatchObject({
    objective: { bvPlanned: 6, mutationVersion: 2 },
  });
  await check(patch(version), 400);
  await check(patch({ ...version, bvPlanned: 7 }), 409);
  await check(patch({ ...version, bvPlanned: 7 }, missing), 404);
  const remove = (body: object) =>
    deleteObjective(send('DELETE', body), ctx(objective.id));
  await check(remove({ confirmed: true }), 400);
  const conflict = await check(
    remove({ ...confirmed, expectedLinkedFeatureIds: [] }),
    409,
  );
  expect(conflict.error.currentLinkedFeatures).toEqual([]);
  expect(
    await check(
      remove({
        confirmed: true,
        expectedMutationVersion: 2,
        expectedLinkedFeatureIds: [],
      }),
    ),
  ).toEqual({ deletedId: objective.id });
});

it('returns votes and comments without any author', async () => {
  const vote = await check(addVote(send('POST', { ...f.scope, counts })), 201);
  expect(Object.keys(vote.tally).sort()).toEqual([
    'average',
    'counts',
    'id',
    'recordedAt',
    'voteCount',
  ]);
  expect(vote.historyCount).toBe(0);
  const zero = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const empty = await check(
    addVote(send('POST', { ...f.scope, counts: zero })),
    400,
  );
  expect(JSON.stringify(empty)).toContain('Enter at least one vote.');
  const { comment } = await check(
    addComment(send('POST', { ...f.scope, text: 'Fine', score: 4 })),
    201,
  );
  expect(Object.keys(comment).sort()).toEqual([
    'createdAt',
    'id',
    'score',
    'text',
  ]);
  await check(
    addComment(send('POST', { ...f.scope, text: 'Fine', author: 'me' })),
    400,
  );
});

it('covers the risk routes', async () => {
  const { risk } = await check(
    addRisk(send('POST', { ...f.scope, title: 'Risk' })),
    201,
  );
  await check(addRisk(send('POST', f.scope)), 400);
  const patch = (body: object, id = risk.id) =>
    editRisk(send('PATCH', body), ctx(id));
  expect(await check(patch({ ...version, roamStatus: 'owned' }))).toMatchObject(
    { risk: { roamStatus: 'owned', mutationVersion: 2 } },
  );
  await check(patch({ ...version, title: 'Stale' }), 409);
  await check(patch({ ...version, title: 'None' }, missing), 404);
  await check(patch({ ...version, scopeType: 'art' }), 400);
  expect(await check(candidates(get({ ...f.scope, kind: 'sprints' })))).toEqual(
    {
      candidates: f.sprints.map((sprint) => ({
        targetType: 'iteration',
        targetId: sprint.id,
        keyLabel: sprint.name,
        titleLabel: 'Sprint capacity',
      })),
    },
  );
  await check(candidates(get({ ...f.scope, kind: 'risks' })), 400);
  const remove = (body: object) =>
    deleteRisk(send('DELETE', body), ctx(risk.id));
  await check(remove(confirmed), 409);
  expect(
    await check(remove({ confirmed: true, expectedMutationVersion: 2 })),
  ).toEqual({ deletedId: risk.id });
});

it('returns 409 from every write once the PI is archived, and 503 without a database', async () => {
  const { objective } = await check(
    addObjective(send('POST', objectiveBody())),
    201,
  );
  const { risk } = await check(
    addRisk(send('POST', { ...f.scope, title: 'Risk' })),
    201,
  );
  const writes = [
    () => addObjective(send('POST', objectiveBody())),
    () =>
      editObjective(
        send('PATCH', { ...version, text: 'Late' }),
        ctx(objective.id),
      ),
    () =>
      deleteObjective(
        send('DELETE', { ...confirmed, expectedLinkedFeatureIds: [] }),
        ctx(objective.id),
      ),
    () => addVote(send('POST', { ...f.scope, counts })),
    () => addComment(send('POST', { ...f.scope, text: 'Late' })),
    () => addRisk(send('POST', { ...f.scope, title: 'Late' })),
    () => editRisk(send('PATCH', { ...version, title: 'Late' }), ctx(risk.id)),
    () => deleteRisk(send('DELETE', confirmed), ctx(risk.id)),
  ];
  const archive = (recordStatus: 'active' | 'archived') =>
    db.update(pis).set({ recordStatus }).where(eq(pis.id, f.pi.id));
  await archive('archived');
  for (const write of writes) await check(write(), 409);
  expect((await check(brief(get(f.scope)))).context.readOnly).toBe(true);
  await archive('active');

  vi.mocked(getDbContext).mockRejectedValue(
    new FoundationError('query', 'Unavailable', 'Restart'),
  );
  for (const call of [
    ...writes,
    () => brief(get(f.scope)),
    () => candidates(get(f.scope)),
  ])
    await check(call(), 503);
});

it('previews and confirms the risks a Work Item delete or move affects', async () => {
  const item = await f.work('Fresh', { sprintId: f.sprints[0].id });
  const { risk } = await check(
    addRisk(
      send('POST', {
        ...f.scope,
        title: 'Linked',
        links: [{ targetType: 'work_item', targetId: item.id }],
      }),
    ),
    201,
  );
  const detail = await check(readItem(get(), ctx(item.id)));
  const affected = [
    {
      riskId: risk.id,
      riskKey: risk.riskKey,
      title: 'Linked',
      roamStatus: 'unroamed',
      linkTypes: ['work_item'],
    },
  ];
  expect(detail).toMatchObject({
    mutationVersion: 0,
    affectedRiskLinksOnDelete: affected,
    affectedRiskLinksOnTeamMove: affected,
  });

  const move = (id: string, expectedAffectedRiskIds?: string[]) =>
    moveTeam(
      send('POST', {
        targetTrainId: f.train.id,
        targetTeamId: f.otherTeam.id,
        expectedMutationVersion: 0,
        expectedAffectedRiskIds,
      }),
      ctx(id),
    );
  const remove = (id: string, body?: object) =>
    deleteItem(send('DELETE', body), ctx(id));
  for (const attempt of [
    () => move(item.id, []),
    () => remove(item.id, { expectedAffectedRiskIds: [] }),
    () => remove(item.id, { expectedMutationVersion: 7 }),
  ])
    expect((await check(attempt(), 409)).error.currentAffectedRisks).toEqual(
      affected,
    );
  await check(remove(item.id, { reason: 'no' }), 400);
  await check(move(item.id, [risk.id]));
  const after = (await check(brief(get(f.scope)))).risks.items.find(
    (row: { id: string }) => row.id === risk.id,
  );
  expect(after).toMatchObject({ links: [], mutationVersion: 2 });
  await check(move((await f.work('Unlinked')).id, []));

  await check(
    remove((await f.work('New')).id, {
      expectedMutationVersion: 0,
      expectedAffectedRiskIds: [],
    }),
  );
  const edited = await f.work('Edited');
  await updateWorkItem(db, edited.id, { title: 'Changed' }, briefClock);
  await check(remove(edited.id, { expectedMutationVersion: 0 }), 409);
  // A live server passes an empty stream when the client sends no body.
  await check(
    deleteItem(
      new Request('http://localhost/api', { method: 'DELETE', body: '' }),
      ctx(edited.id),
    ),
  );
  await check(remove((await f.work('No body')).id));
});

it('deletes a Feature through the impact preview', async () => {
  const feature = await f.feature('Linked');
  await check(
    addObjective(
      send('POST', { ...objectiveBody(), featureIds: [feature.id] }),
    ),
    201,
  );
  const remove = (body?: object) =>
    deleteFeature(send('DELETE', body), ctx(feature.id));
  await check(remove(), 409);
  await check(impact(get(), ctx(feature.id)), 400);
  const preview = await check(
    impact(get({ action: 'delete' }), ctx(feature.id)),
  );
  expect(preview.affectedObjectives).toHaveLength(1);
  await check(
    remove({ expectedImpactPreviewRevision: preview.previewRevision }),
  );
});
