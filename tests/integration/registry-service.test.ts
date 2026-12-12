import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { deletePi } from '@/application/organization/cadence-service';
import {
  deleteTeam,
  deleteTrain,
} from '@/application/organization/organization-service';
import * as registry from '@/application/registry/registry-service';
import {
  featureEstimateRevisions,
  featureKeySequences,
  pis,
  teams,
  trains,
} from '@/persistence/schema';

let root: string;
let client: PGlite;
let db: PgliteDatabase;

const id = (n: number) =>
  `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [artA, artB, artC] = [id(1), id(2), id(3)] as const;
const [bohol, palawan, archivedTeam, cebu] = [
  id(4),
  id(5),
  id(6),
  id(7),
] as const;
const [piA, piNext, archivedPi, piB] = [id(8), id(9), id(10), id(11)] as const;

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'azusa-registry-service-'));
  client = new PGlite(root);
  db = drizzle(client);
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
}, 30000);

afterAll(async () => {
  await client?.close();
  if (root) await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  await client.exec('TRUNCATE trains CASCADE');
});

async function seedOrganization() {
  await db.insert(trains).values([
    { id: artB, name: 'Platform' },
    { id: artA, name: 'Payments' },
    { id: artC, name: 'Archive', recordStatus: 'archived' },
  ]);
  await db.insert(teams).values([
    { id: bohol, trainId: artA, name: 'Bohol' },
    { id: palawan, trainId: artA, name: 'Palawan' },
    {
      id: archivedTeam,
      trainId: artA,
      name: 'Archived Team',
      recordStatus: 'archived',
    },
    { id: cebu, trainId: artB, name: 'Cebu' },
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
      id: piNext,
      trainId: artA,
      name: 'PI 2',
      startDate: '2027-03-01',
      endDate: '2027-03-12',
      lifecycleStatus: 'closed',
    },
    {
      id: archivedPi,
      trainId: artA,
      name: 'Archived PI',
      startDate: '2027-04-01',
      endDate: '2027-04-12',
      recordStatus: 'archived',
    },
    {
      id: piB,
      trainId: artB,
      name: 'PI 1',
      startDate: '2027-02-08',
      endDate: '2027-02-19',
    },
  ]);
}

it('returns an empty snapshot when no ART is active, then defaults to the first ART and scopes its data', async () => {
  expect(await registry.getRegistryView(db)).toEqual({
    trains: [],
    selectedTrainId: null,
    nextFeatureKey: null,
    teams: [],
    pis: [],
    projects: [],
    features: [],
  });
  await seedOrganization();
  const view = await registry.getRegistryView(db);
  expect(view.selectedTrainId).toBe(artA);
  expect(view.trains.map(({ id }) => id)).toEqual([artA, artB]);
  expect(view.teams.map(({ id }) => id)).toEqual([bohol, palawan]);
  expect(view.pis).toEqual([
    expect.objectContaining({ id: piA, lifecycleStatus: 'planning' }),
    expect.objectContaining({ id: piNext, lifecycleStatus: 'closed' }),
  ]);
  expect(view.projects).toEqual([]);
  await expect(
    registry.getRegistryView(db, { trainId: id(99) }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    registry.getRegistryView(db, { trainId: artC }),
  ).rejects.toMatchObject({ status: 409 });
});

it('preserves ownership, audit history, counters, and deletion guards across registry operations', async () => {
  await seedOrganization();
  const projectInput = {
    trainId: artA,
    name: 'Saved Payments',
    color: '#2f62c8',
  };
  const project = await registry.createProject(db, projectInput, {
    actor: 'creator',
  });
  const empty = await registry.createProject(db, {
    ...projectInput,
    name: 'Empty',
  });
  const other = await registry.createProject(db, {
    ...projectInput,
    trainId: artB,
  });
  expect(project).toMatchObject({
    featureCount: 0,
    participatingTeams: [],
    color: '#2F62C8',
    createdBy: 'creator',
  });
  await expect(
    registry.createProject(db, { ...projectInput, name: ' saved payments ' }),
  ).rejects.toMatchObject({ status: 409 });

  const input = {
    projectId: project.id,
    owningTeamId: bohol,
    piId: piA,
    name: 'Saved cards',
    colorToken: 'sky',
  };
  const first = await registry.createFeature(
    db,
    { ...input, initialEstimate: { value: 15, unit: 'days' } },
    { actor: 'creator' },
  );
  const second = await registry.createFeature(db, {
    ...input,
    owningTeamId: palawan,
    piId: piNext,
  });
  const manual = await registry.createFeature(db, {
    ...input,
    featureKey: ' f-3 ',
  });
  const fourth = await registry.createFeature(db, input);
  expect([
    first.featureKey,
    second.featureKey,
    manual.featureKey,
    fourth.featureKey,
  ]).toEqual(['F-1', 'F-2', 'f-3', 'F-4']);
  expect(second).toMatchObject({
    currentEstimate: null,
    estimateHistory: [],
    estimateRevisionCount: 0,
  });
  const separate = await registry.createFeature(db, {
    ...input,
    projectId: other.id,
    owningTeamId: cebu,
    piId: piB,
    featureKey: 'F-1',
  });
  expect(separate.featureKey).toBe('F-1');
  await expect(
    registry.createFeature(db, { ...input, featureKey: ' f-1 ' }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    registry.createFeature(db, { ...input, piId: piB }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    registry.updateFeature(db, first.id, {
      projectId: other.id,
      owningTeamId: cebu,
      piId: piB,
    }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    registry.updateFeature(db, first.id, { featureKey: 'F-2' }),
  ).rejects.toMatchObject({ status: 409 });

  const updated = await registry.updateFeature(
    db,
    first.id,
    { featureKey: 'F-1A' },
    { actor: 'editor' },
  );
  expect(updated).toMatchObject({
    id: first.id,
    featureKey: 'F-1A',
    createdAt: first.createdAt,
    createdBy: 'creator',
    updatedBy: 'editor',
  });
  expect(updated.updatedAt).not.toBe(first.updatedAt);
  const appended = await registry.addFeatureEstimateRevision(
    db,
    first.id,
    { value: 4.35, unit: 'weeks', note: ' Refined ' },
    { actor: 'estimator' },
  );
  expect(appended.revision).toMatchObject({
    revisionNumber: 2,
    estimateValue: 4.35,
    estimateUnit: 'weeks',
    note: 'Refined',
    createdBy: 'estimator',
  });
  expect(appended.feature.estimateHistory).toEqual([
    first.estimateHistory[0],
    appended.revision,
  ]);
  expect(appended.feature.currentEstimate).toEqual(appended.revision);
  const view = await registry.getRegistryView(db, { trainId: artA });
  expect(view.features).toHaveLength(4);
  expect(view.projects).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: empty.id,
        participatingTeams: [],
        featureCount: 0,
      }),
      expect.objectContaining({
        id: project.id,
        participatingTeams: [
          { id: bohol, name: 'Bohol', recordStatus: 'active' },
          { id: palawan, name: 'Palawan', recordStatus: 'active' },
        ],
        featureCount: 4,
      }),
    ]),
  );
  expect(view.features.find(({ id }) => id === first.id)).toMatchObject({
    currentEstimate: appended.revision,
    estimateRevisionCount: 2,
  });
  expect(view.features.find(({ id }) => id === first.id)).not.toHaveProperty(
    'estimateHistory',
  );
  expect(
    await registry.updateProject(db, project.id, {
      name: 'Saved cards program',
      description: ' Scope ',
    }),
  ).toMatchObject({
    name: 'Saved cards program',
    description: 'Scope',
    featureCount: 4,
  });

  await expect(registry.deleteProject(db, project.id)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining('4'),
  });
  await expect(deleteTrain(db, artA)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining('Projects'),
  });
  await expect(deleteTeam(db, bohol)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining('Features'),
  });
  await expect(deletePi(db, piA)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining('Features'),
  });

  await client.exec(
    'CREATE TABLE probe (feature_id text REFERENCES features(id) ON DELETE RESTRICT)',
  );
  await client.query('INSERT INTO probe (feature_id) VALUES ($1)', [first.id]);
  const beforeDelete = await registry.getFeatureDetail(db, first.id);
  await expect(registry.deleteFeature(db, first.id)).rejects.toMatchObject({
    status: 409,
  });
  expect(await registry.getFeatureDetail(db, first.id)).toEqual(beforeDelete);
  expect(
    await db
      .select()
      .from(featureKeySequences)
      .where(eq(featureKeySequences.trainId, artA)),
  ).toEqual([expect.objectContaining({ lastNumber: 4 })]);
  await client.exec('DROP TABLE probe');
  expect(await registry.deleteFeature(db, first.id)).toEqual({
    deletedId: first.id,
  });
  expect(
    await db
      .select()
      .from(featureEstimateRevisions)
      .where(eq(featureEstimateRevisions.featureId, first.id)),
  ).toEqual([]);
  await registry.deleteFeature(db, fourth.id);
  expect((await registry.createFeature(db, input)).featureKey).toBe('F-5');
  expect(await registry.deleteProject(db, empty.id)).toEqual({
    deletedId: empty.id,
  });

  await expect(
    registry.createFeature(db, { ...input, owningTeamId: archivedTeam }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    registry.createFeature(db, { ...input, piId: archivedPi }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    registry.updateFeature(db, second.id, {
      owningTeamId: archivedTeam,
      piId: archivedPi,
    }),
  ).rejects.toMatchObject({ status: 409 });
  await db
    .update(teams)
    .set({ recordStatus: 'archived' })
    .where(eq(teams.id, palawan));
  await db
    .update(pis)
    .set({ recordStatus: 'archived' })
    .where(eq(pis.id, piNext));
  expect(
    await registry.updateFeature(db, second.id, {
      description: 'Legacy owner',
      owningTeamId: palawan,
      piId: piNext,
    }),
  ).toMatchObject({
    owningTeamStatus: 'archived',
    piStatus: 'archived',
    description: 'Legacy owner',
  });
  const archivedView = await registry.getRegistryView(db, { trainId: artA });
  expect(archivedView.teams.map(({ id }) => id)).toContain(palawan);
  expect(archivedView.teams.map(({ id }) => id)).not.toContain(archivedTeam);
  expect(archivedView.pis.map(({ id }) => id)).toContain(piNext);
  expect(archivedView.pis.map(({ id }) => id)).not.toContain(archivedPi);
  expect(
    (
      await registry.addFeatureEstimateRevision(db, second.id, {
        value: 0.29,
        unit: 'sp',
      })
    ).revision.revisionNumber,
  ).toBe(1);

  await db
    .update(trains)
    .set({ recordStatus: 'archived' })
    .where(eq(trains.id, artB));
  for (const action of [
    () => registry.getRegistryView(db, { trainId: artB }),
    () => registry.getFeatureDetail(db, separate.id),
    () => registry.createProject(db, { ...projectInput, trainId: artB }),
    () => registry.updateProject(db, other.id, { name: 'Archived' }),
    () => registry.deleteProject(db, other.id),
    () =>
      registry.createFeature(db, {
        ...input,
        projectId: other.id,
        owningTeamId: cebu,
        piId: piB,
      }),
    () => registry.updateFeature(db, separate.id, { name: 'Archived' }),
    () => registry.deleteFeature(db, separate.id),
    () =>
      registry.addFeatureEstimateRevision(db, separate.id, {
        value: 4.5,
        unit: 'weeks',
      }),
  ]) {
    await expect(action()).rejects.toMatchObject({
      status: 409,
      message: 'ART is archived.',
    });
  }
  expect(
    (await registry.getRegistryView(db)).trains.map(({ id }) => id),
  ).toEqual([artA]);
  await db
    .update(trains)
    .set({ recordStatus: 'active' })
    .where(eq(trains.id, artB));
  const automatic = await registry.createFeature(db, {
    ...input,
    projectId: other.id,
    owningTeamId: cebu,
    piId: piB,
  });
  expect(automatic.featureKey).toBe('F-2');
  await registry.deleteFeature(db, separate.id);
  await registry.deleteFeature(db, automatic.id);
  await registry.deleteProject(db, other.id);
  await deleteTeam(db, cebu);
  await deletePi(db, piB);
  await deleteTrain(db, artB);
  expect(
    await db
      .select()
      .from(featureKeySequences)
      .where(eq(featureKeySequences.trainId, artB)),
  ).toEqual([]);
}, 30000);

it('previews keys without consuming them and preserves audit and history on edits and moves', async () => {
  await seedOrganization();
  const add = (trainId: string, name: string) =>
    registry.createProject(db, { trainId, name, color: '#4A7FD4' });
  const source = await add(artA, 'Checkout');
  const target = await add(artA, 'Wallet');
  const foreign = await add(artB, 'Foreign');
  const input = {
    projectId: source.id,
    owningTeamId: palawan,
    piId: piA,
    name: 'Cards',
    colorToken: 'sky',
  };
  const manual = await registry.createFeature(db, {
    ...input,
    featureKey: 'f-1',
  });
  expect(
    (await registry.getRegistryView(db, { trainId: artA })).nextFeatureKey,
  ).toBe('F-2');
  expect(await db.select().from(featureKeySequences)).toEqual([]);
  const auto = await registry.createFeature(
    db,
    { ...input, initialEstimate: { value: 1, unit: 'weeks' } },
    { actor: 'creator' },
  );
  const first = auto.currentEstimate!;
  expect(auto.featureKey).toBe('F-2');
  await expect(
    registry.updateLatestEstimateRevision(db, manual.id, first.id, {
      note: 'x',
    }),
  ).rejects.toMatchObject({ status: 404 });
  const edited = await registry.updateLatestEstimateRevision(
    db,
    auto.id,
    first.id,
    { note: 'Updated' },
    { actor: 'editor' },
  );
  expect(edited.revision).toEqual({
    ...first,
    note: 'Updated',
    editedAt: expect.any(String),
    editedBy: 'editor',
  });
  expect(edited.feature.updatedBy).toBe('editor');
  const appended = await registry.addFeatureEstimateRevision(db, auto.id, {
    value: 5,
    unit: 'sp',
  });
  await expect(
    registry.updateLatestEstimateRevision(db, auto.id, first.id, {
      note: 'Older',
    }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    registry.moveProjectFeatures(db, source.id, {
      targetProjectId: foreign.id,
    }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    registry.moveProjectFeatures(db, source.id, { targetProjectId: source.id }),
  ).rejects.toMatchObject({ status: 400 });
  await db
    .update(trains)
    .set({ recordStatus: 'archived' })
    .where(eq(trains.id, artA));
  await expect(
    registry.updateLatestEstimateRevision(db, auto.id, appended.revision.id, {
      note: 'Archived',
    }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    registry.moveProjectFeatures(db, source.id, { targetProjectId: target.id }),
  ).rejects.toMatchObject({ status: 409 });
  await db
    .update(trains)
    .set({ recordStatus: 'active' })
    .where(eq(trains.id, artA));
  expect(
    await registry.moveProjectFeatures(
      db,
      source.id,
      { targetProjectId: target.id },
      { actor: 'mover' },
    ),
  ).toMatchObject({
    moved: 2,
    project: { featureCount: 0 },
    target: { featureCount: 2 },
  });
  expect(await registry.getFeatureDetail(db, auto.id)).toMatchObject({
    id: auto.id,
    projectId: target.id,
    featureKey: auto.featureKey,
    owningTeamId: palawan,
    piId: piA,
    updatedBy: 'mover',
    estimateHistory: appended.feature.estimateHistory,
  });
  expect(await registry.deleteProject(db, source.id)).toEqual({
    deletedId: source.id,
  });
});

it('lists Feature keys in numeric order regardless of creation order', async () => {
  await seedOrganization();
  const project = await registry.createProject(db, {
    trainId: artA,
    name: 'Payments',
    color: '#123456',
  });
  for (const featureKey of ['F-10', 'F-2', 'F-1']) {
    await registry.createFeature(db, {
      projectId: project.id,
      owningTeamId: bohol,
      piId: piA,
      colorToken: 'sky',
      name: 'Saved cards',
      featureKey,
    });
  }
  const view = await registry.getRegistryView(db, { trainId: artA });
  expect(view.features.map(({ featureKey }) => featureKey)).toEqual([
    'F-1',
    'F-2',
    'F-10',
  ]);
});

it('allocates distinct automatic keys and revision numbers across concurrent requests', async () => {
  await seedOrganization();
  const project = await registry.createProject(db, {
    trainId: artA,
    name: 'Payments',
    color: '#123456',
  });
  const input = {
    projectId: project.id,
    owningTeamId: bohol,
    piId: piA,
    colorToken: 'sky',
    name: 'Saved cards',
  };
  const [first, second] = await Promise.all([
    registry.createFeature(db, input),
    registry.createFeature(db, input),
  ]);
  expect([first.featureKey, second.featureKey].sort()).toEqual(['F-1', 'F-2']);
  const revisions = await Promise.all([
    registry.addFeatureEstimateRevision(db, first.id, {
      value: 1.1,
      unit: 'days',
    }),
    registry.addFeatureEstimateRevision(db, first.id, {
      value: 4.35,
      unit: 'weeks',
    }),
  ]);
  expect(
    revisions.map(({ revision }) => revision.revisionNumber).sort(),
  ).toEqual([1, 2]);
  expect(
    (await registry.getFeatureDetail(db, first.id)).estimateHistory,
  ).toHaveLength(2);
});
