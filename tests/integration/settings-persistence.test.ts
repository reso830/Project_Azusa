import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  copyDevelopmentDefaults,
  createCategory,
  getTeamPiAllocation,
  resetTeamPiAllocation,
  saveTeamPiAllocation,
  updateCategory,
} from '@/application/categories/category-service';
import { createPi } from '@/application/organization/cadence-service';
import { createTeam } from '@/application/organization/organization-service';
import {
  getAboutMetadata,
  getBackupAndDataView,
} from '@/application/settings/backup-data-service';
import {
  getTeamDefaults,
  updateTeamDefaults,
} from '@/application/settings/team-defaults-service';
import { closeDbContext } from '@/persistence/client';
import { createManualBackup } from '@/persistence/backup';
import { runMigrations } from '@/persistence/migrate';
import {
  categories,
  pis,
  teamCategoryAllocations,
  teamCategoryDefaults,
  teamOverheadDefaults,
  trains,
} from '@/persistence/schema';
import { APP_VERSION } from '@/persistence/version';

const clock = { today: '2027-01-04' };
let root: string;
let client: PGlite;
let db: PgliteDatabase;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'azusa-settings-service-'));
  const dbDir = path.join(root, 'persistence');
  client = new PGlite(dbDir);
  db = drizzle(client);
  await runMigrations({ db, dbDir, ...clock });
}, 90000);

afterEach(async () => {
  try {
    await closeDbContext();
    await client?.close();
  } finally {
    if (root) await rm(root, { recursive: true, force: true });
  }
}, 30000);

async function settingsFixture() {
  const [train] = await db
    .insert(trains)
    .values({ name: 'Settings ART' })
    .returning();
  const trainId = train!.id;
  const team = await createTeam(db, { trainId, name: 'Settings Team' }, clock);
  const [feature, maintenance, training] = await db
    .insert(categories)
    .values([
      {
        trainId,
        name: 'Development',
        shortLabel: 'DEV',
        color: '#123456',
        kind: 'development',
        semanticRole: 'standard',
        sortOrder: 1,
        defaultPct: 60,
      },
      {
        trainId,
        name: 'Maintenance',
        shortLabel: 'MNT',
        color: '#654321',
        kind: 'development',
        semanticRole: 'maintenance_bugs',
        sortOrder: 2,
        defaultPct: 40,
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
    trainId,
    team,
    feature: feature!,
    maintenance: maintenance!,
    training: training!,
  };
}

it('updates Team defaults atomically and preserves stored hours and percentages when switching modes', async () => {
  const { team, feature, maintenance, training } = await settingsFixture();
  const teamId = team.id;
  expect((await getTeamDefaults(db, teamId)).allocationDefaults).toMatchObject({
    isValid: true,
    effectiveTotalPct: 100,
  });
  expect(await db.$count(teamCategoryDefaults)).toBe(0);
  expect(await db.$count(teamOverheadDefaults)).toBe(0);
  await expect(async () =>
    updateTeamDefaults(db, { teamId, dailyStandupMinutes: 5 }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    updateTeamDefaults(db, {
      teamId,
      planningStyle: 'owner',
      allocationOverrides: [{ categoryId: feature.id, overridePct: 70 }],
    }),
  ).rejects.toMatchObject({ status: 400 });
  expect((await getTeamDefaults(db, teamId)).team.planningStyle).toBe(
    'distributed',
  );
  const values = {
    categoryId: training.id,
    fixedHoursValue: 4.25,
    percentValue: 10,
  };
  const updated = await updateTeamDefaults(db, {
    teamId,
    planningStyle: 'owner',
    hoursPerDay: 7.5,
    dailyStandupMinutes: 0,
    velocityRollingWindow: 6,
    seedNormalizedVelocity: 0.9,
    deductionMode: 'fixed_hours',
    overheadDefaults: [values],
    allocationOverrides: [
      { categoryId: feature.id, overridePct: 70 },
      { categoryId: maintenance.id, overridePct: 30 },
    ],
  });
  expect(updated.team).toMatchObject({
    planningStyle: 'owner',
    hoursPerDay: 7.5,
    dailyStandupMinutes: 0,
    velocityRollingWindow: 6,
    seedNormalizedVelocity: 0.9,
    deductionMode: 'fixed_hours',
  });
  expect(
    updated.allocationDefaults.rows.map(({ effectivePct }) => effectivePct),
  ).toEqual([70, 30]);
  const percent = await updateTeamDefaults(db, {
    teamId,
    deductionMode: 'percent',
    dailyStandupMinutes: 15,
  });
  expect(percent.team).toMatchObject({
    deductionMode: 'percent',
    dailyStandupMinutes: 15,
  });
  expect(percent.overheadDefaults).toEqual([expect.objectContaining(values)]);
  expect(
    (await updateTeamDefaults(db, { teamId, deductionMode: 'fixed_hours' }))
      .overheadDefaults,
  ).toEqual(percent.overheadDefaults);
  expect(await db.$count(teamCategoryAllocations)).toBe(0);
});

it('copies drifted defaults once at PI and Team creation and never inherits them on PI reads', async () => {
  const { trainId, team, feature, maintenance, training } =
    await settingsFixture();
  const teamId = team.id;
  const archived = await createCategory(
    db,
    {
      trainId,
      name: 'Archived',
      shortLabel: 'ARC',
      color: '#432156',
      kind: 'development',
      semanticRole: 'standard',
    },
    clock,
  );
  await updateCategory(db, archived.id, { recordStatus: 'archived' }, clock);
  await updateTeamDefaults(db, {
    teamId,
    allocationOverrides: [
      { categoryId: feature.id, overridePct: 72 },
      { categoryId: maintenance.id, overridePct: 28 },
    ],
  });
  // Simulate an effective default split drifting because an inherited percentage changes.
  await db
    .delete(teamCategoryDefaults)
    .where(
      and(
        eq(teamCategoryDefaults.teamId, teamId),
        eq(teamCategoryDefaults.categoryId, maintenance.id),
      ),
    );
  const pi = await createPi(
    db,
    {
      trainId,
      name: 'First PI',
      startDate: '2027-01-04',
      endDate: '2027-02-26',
    },
    clock,
  );
  const pair = { teamId, piId: pi.id };
  expect(await getTeamPiAllocation(db, pair, clock)).toMatchObject({
    isConfigured: true,
    effectiveTotalPct: 112,
    isValid: false,
    hasDrift: true,
    items: [
      { categoryId: feature.id, overridePct: 72 },
      { categoryId: maintenance.id, overridePct: 40 },
    ],
  });
  const initial = await db.select().from(teamCategoryAllocations);
  await db.transaction((tx) => copyDevelopmentDefaults(tx, pair, 'local:test'));
  expect(await db.select().from(teamCategoryAllocations)).toEqual(initial);
  const closed = await createPi(
    db,
    {
      trainId,
      name: 'Closed PI',
      startDate: '2026-09-07',
      endDate: '2026-10-30',
    },
    clock,
  );
  await db
    .update(pis)
    .set({ lifecycleStatus: 'closed' })
    .where(eq(pis.id, closed.id));
  const newTeam = await createTeam(db, { trainId, name: 'New Team' }, clock);
  expect(
    await getTeamPiAllocation(db, { ...pair, teamId: newTeam.id }, clock),
  ).toMatchObject({ effectiveTotalPct: 100, isConfigured: true });
  const allocationCount = await db.$count(teamCategoryAllocations);
  expect(
    await getTeamPiAllocation(
      db,
      { teamId: newTeam.id, piId: closed.id },
      clock,
    ),
  ).toMatchObject({ effectiveTotalPct: 0, isConfigured: false });
  expect(await db.$count(teamCategoryAllocations)).toBe(allocationCount);

  await updateTeamDefaults(db, {
    teamId,
    allocationOverrides: [
      { categoryId: feature.id, overridePct: 65 },
      { categoryId: maintenance.id, overridePct: 35 },
    ],
  });
  expect((await getTeamPiAllocation(db, pair, clock)).effectiveTotalPct).toBe(
    112,
  );
  const reset = await resetTeamPiAllocation(db, pair, clock);
  expect(reset.items.map(({ overridePct }) => overridePct)).toEqual([65, 35]);
  const added = await createCategory(
    db,
    {
      trainId,
      name: 'New dev',
      shortLabel: 'NEW',
      color: '#432156',
      kind: 'development',
      semanticRole: 'standard',
    },
    clock,
  );
  await updateCategory(db, archived.id, { recordStatus: 'active' }, clock);
  await updateCategory(
    db,
    training.id,
    { kind: 'development', semanticRole: 'standard' },
    clock,
  );
  const count = await db.$count(teamCategoryAllocations);
  const view = await getTeamPiAllocation(db, pair, clock);
  for (const category of [added, archived, training]) {
    expect(
      view.items.find(({ categoryId }) => categoryId === category.id),
    ).toMatchObject({
      overridePct: 0,
      effectivePct: 0,
      source: 'unallocated_in_pi',
    });
  }
  expect(await db.$count(teamCategoryAllocations)).toBe(count);
  const overrides = view.items.map(({ categoryId, overridePct }) => ({
    categoryId,
    overridePct,
  }));
  expect(
    (await saveTeamPiAllocation(db, { ...pair, overrides }, clock))
      .effectiveTotalPct,
  ).toBe(100);
  const nullEdit = overrides.map((entry) =>
    entry.categoryId === feature.id ? { ...entry, overridePct: null } : entry,
  );
  await saveTeamPiAllocation(db, { ...pair, overrides: nullEdit }, clock);
  expect(
    await db
      .select({ overridePct: teamCategoryAllocations.overridePct })
      .from(teamCategoryAllocations)
      .where(
        and(
          eq(teamCategoryAllocations.teamId, teamId),
          eq(teamCategoryAllocations.piId, pi.id),
          eq(teamCategoryAllocations.categoryId, feature.id),
        ),
      ),
  ).toEqual([{ overridePct: 65 }]);
});

it('exposes database health and About metadata even when the active database fails', async () => {
  const options = {
    dbDir: path.join(root, 'active'),
    backupDir: path.join(root, 'backups'),
  };
  expect(await getBackupAndDataView(options)).toMatchObject({
    database: {
      status: 'healthy',
      schemaVersion: '0005_settings_m0_alignment',
      issue: null,
      nextSteps: null,
    },
    backupDirectory: options.backupDir,
    backups: [],
    retention: { maxAutomatic: 10, automaticCount: 0, manualCount: 0 },
    cliCommands: {
      backup: 'npm run db:backup',
      verifyRestore: 'npm run db:restore -- --from latest',
      activeRestore:
        'npm run db:restore -- --from <backup-id> --to .azusa/data/db --force-overwrite-active',
    },
  });
  expect((await getAboutMetadata(options)).lastBackup).toBeNull();
  await closeDbContext();
  const backup = await createManualBackup(options);
  const badPath = path.join(root, 'not-a-database-directory');
  await writeFile(badPath, 'file in place of a directory');
  const invalid = { ...options, dbDir: badPath };
  expect(await getBackupAndDataView(invalid)).toMatchObject({
    database: {
      status: 'problem_found',
      issue: expect.any(String),
      nextSteps: expect.any(String),
    },
    retention: { maxAutomatic: 10, automaticCount: 0, manualCount: 1 },
  });
  expect(await getAboutMetadata(invalid)).toMatchObject({
    appVersion: APP_VERSION,
    buildId: expect.any(String),
    databasePath: badPath,
    tagline: 'SAFe planning for Scrum Masters',
    lastBackup: {
      backupId: backup.backupId,
      kind: 'manual',
      createdAt: backup.createdAt,
    },
  });
}, 60000);
