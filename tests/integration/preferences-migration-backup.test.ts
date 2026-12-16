import { execFile } from 'node:child_process';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { getFoundationHealth } from '@/application/health/health-service';
import {
  AppMetadataEntrySchema,
  AppMetadataValueSchema,
} from '@/domain/health/schemas';
import { closeDbContext, getDbContext } from '@/persistence/client';
import { memberPreferences } from '@/persistence/schema';

const migrationsFolder = path.resolve('src/persistence/migrations');
const baselineTag = '0006_sprint_archive';
const latestTag = '0010_allow_unassigned_sprint_work_items';
const memberId = '61daaf34-dacf-413c-8691-0797a3ce40ab';

async function copyBaseline(target: string) {
  const journal = JSON.parse(
    await readFile(
      path.join(migrationsFolder, 'meta', '_journal.json'),
      'utf8',
    ),
  ) as {
    entries: { tag: string }[];
  };
  const baselineIndex = journal.entries.findIndex(
    ({ tag }) => tag === baselineTag,
  );
  expect(baselineIndex).toBeGreaterThanOrEqual(0);
  journal.entries = journal.entries.slice(0, baselineIndex + 1);
  await mkdir(path.join(target, 'meta'), { recursive: true });
  await writeFile(
    path.join(target, 'meta', '_journal.json'),
    JSON.stringify(journal),
  );
  await Promise.all(
    journal.entries.map(({ tag }) =>
      copyFile(
        path.join(migrationsFolder, `${tag}.sql`),
        path.join(target, `${tag}.sql`),
      ),
    ),
  );
}

async function readPublicRows(client: PGlite, tableNames?: readonly string[]) {
  const tables =
    tableNames ??
    (
      await client.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
      )
    ).rows.map(({ tablename }) => tablename);
  const entries = [];
  for (const table of tables) {
    const identifier = `"${table.replaceAll('"', '""')}"`;
    const { rows } = await client.query<Record<string, unknown>>(
      `SELECT * FROM public.${identifier} AS record ORDER BY to_jsonb(record)::text`,
    );
    entries.push([table, rows] as const);
  }
  return Object.fromEntries(entries);
}

it('upgrades a populated 0006 database and round-trips operator metadata and preferences through the CLI', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f021-upgrade-'));
  const options = {
    dbDir: path.join(root, 'db'),
    backupDir: path.join(root, 'backups'),
  };
  const baseline = path.join(root, 'migrations');
  const restoredDir = path.join(root, 'restored');
  try {
    await copyBaseline(baseline);
    const original = await getDbContext({
      ...options,
      migrationsFolder: baseline,
    });
    expect((await getFoundationHealth(options)).migrations.latestTag).toBe(
      baselineTag,
    );
    await original.client.exec(`
      INSERT INTO trains (id, name) VALUES ('art', 'Payments');
      INSERT INTO teams (id, train_id, name) VALUES ('team', 'art', 'Palawan'), ('preferred', 'art', 'Cebu');
      INSERT INTO pis (id, train_id, name, start_date, end_date)
        VALUES ('pi', 'art', 'PI 1', '2027-02-08', '2027-02-19');
      INSERT INTO iterations (id, pi_id, name, start_date, end_date, record_status)
        VALUES ('sprint', 'pi', 'Sprint 1', '2027-02-08', '2027-02-19', 'archived');
      INSERT INTO categories (id, train_id, name, short_label, color, kind, semantic_role, default_pct)
        VALUES ('dev', 'art', 'Development', 'DEV', '#123456', 'development', 'standard', 100);
      INSERT INTO team_category_allocations (id, team_id, pi_id, category_id, override_pct)
        VALUES ('allocation', 'team', 'pi', 'dev', 75);
      INSERT INTO team_pi_velocity_overrides (id, team_id, pi_id, velocity)
        VALUES ('velocity', 'team', 'pi', 25.5);
      INSERT INTO meetings (id, team_id, date, name, duration_minutes, whole_team)
        VALUES ('meeting', 'team', '2027-02-08', 'Review', 60, true);
      INSERT INTO team_category_defaults (id, team_id, category_id, override_pct)
        VALUES ('category-default', 'team', 'dev', 80);
      INSERT INTO team_pi_capacity_reviews (id, team_id, pi_id, review_kind)
        VALUES ('capacity-review', 'team', 'pi', 'post_fte_general_work');
    `);
    await original.client.query(
      `
      INSERT INTO members (id, location_id, full_name, initials, role)
        SELECT $1, id, 'Sam Morales', 'SM', 'SM' FROM locations WHERE code = 'PH'
    `,
      [memberId],
    );
    const before = await readPublicRows(original.client);
    expect(before.members).toHaveLength(1);
    expect(before).not.toHaveProperty('member_preferences');
    await closeDbContext();

    const upgraded = await getDbContext(options);
    expect(upgraded.startupBackup.trigger).toBe('auto');
    expect((await getFoundationHealth(options)).migrations).toMatchObject({
      applied: true,
      count: 11,
      latestTag,
    });
    expect(await readPublicRows(upgraded.client, Object.keys(before))).toEqual({
      ...before,
      categories: before.categories?.map((row) => ({
        ...row,
        workflow_id: expect.any(String),
      })),
    });
    expect(
      (await upgraded.client.query('SELECT * FROM member_preferences')).rows,
    ).toEqual([]);
    const entry = { key: 'local_operator_member_id', value: { memberId } };
    await upgraded.client.query(
      'INSERT INTO app_metadata (id, key, value) VALUES ($1, $2, $3::jsonb)',
      [crypto.randomUUID(), entry.key, JSON.stringify(entry.value)],
    );
    await upgraded.db.insert(memberPreferences).values({
      memberId,
      homeTimeZone: 'Asia/Manila',
      additionalTimeZones: ['America/New_York', 'Europe/Warsaw'],
      weekStartsOn: 'sunday',
      startupScreen: 'calendar',
      defaultTeamId: 'preferred',
    });
    expect(AppMetadataValueSchema.parse(entry.value)).toEqual(entry.value);
    expect(AppMetadataEntrySchema.parse(entry)).toEqual(entry);
    expect(
      AppMetadataEntrySchema.safeParse({
        ...entry,
        value: { memberId: 'invalid' },
      }).success,
    ).toBe(false);
    expect(await getFoundationHealth(options)).toMatchObject({
      status: 'healthy',
      database: { metadataCount: (before.app_metadata?.length ?? 0) + 1 },
    });
    const saved = await readPublicRows(upgraded.client);
    await closeDbContext();

    const run = promisify(execFile);
    const cli = path.resolve('node_modules/tsx/dist/cli.mjs');
    const env = {
      ...process.env,
      AZUSA_DB_DIR: options.dbDir,
      AZUSA_BACKUP_DIR: options.backupDir,
    };
    const backup = await run(process.execPath, [cli, 'scripts/db/backup.ts'], {
      env,
    });
    const { backupId } = JSON.parse(backup.stdout) as { backupId: string };
    expect(backupId).toMatch(/-manual$/);
    const restored = await run(
      process.execPath,
      [cli, 'scripts/db/restore.ts', '--from', backupId, '--to', restoredDir],
      { env },
    );
    expect(JSON.parse(restored.stdout)).toMatchObject({ ok: true, backupId });
    const reopened = new PGlite(restoredDir);
    try {
      expect(await readPublicRows(reopened)).toEqual(saved);
    } finally {
      await reopened.close();
    }
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);

it('enforces Preferences SQL defaults and constraints and applies the foreign key lifecycle', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f021-constraints-'));
  try {
    const { client } = await getDbContext({
      dbDir: path.join(root, 'db'),
      backupDir: path.join(root, 'backups'),
    });
    await client.exec(`
      INSERT INTO trains (id, name) VALUES ('art', 'Payments');
      INSERT INTO teams (id, train_id, name) VALUES ('team', 'art', 'Cebu');
      INSERT INTO members (id, location_id, full_name, initials, role)
        SELECT 'member', id, 'Sam Morales', 'SM', 'SM' FROM locations WHERE code = 'PH';
      INSERT INTO member_preferences (id, member_id, home_time_zone)
        VALUES ('pref', 'member', 'UTC');
    `);
    const readPreferences = async () =>
      (
        await client.query<Record<string, unknown>>(
          'SELECT * FROM member_preferences',
        )
      ).rows;
    expect(await readPreferences()).toEqual([
      expect.objectContaining({
        additional_time_zones: [],
        week_starts_on: 'monday',
        startup_screen: 'capacity',
        default_team_id: null,
      }),
    ]);
    await expect(
      client.exec(
        "INSERT INTO member_preferences (id, member_id, home_time_zone) VALUES ('duplicate', 'member', 'UTC')",
      ),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'member_preferences_member_id_unique',
    });
    for (const assignment of [
      "home_time_zone = ' '",
      "additional_time_zones = '{}'",
      'additional_time_zones = \'["UTC","Asia/Manila","Europe/Warsaw"]\'',
      "week_starts_on = 'saturday'",
      "startup_screen = ' '",
    ]) {
      await expect(
        client.exec(`UPDATE member_preferences SET ${assignment}`),
        assignment,
      ).rejects.toMatchObject({ code: '23514' });
    }
    await client.exec("UPDATE member_preferences SET default_team_id = 'team'");
    const linked = await readPreferences();
    await client.exec(
      "UPDATE members SET record_status = 'archived' WHERE id = 'member'",
    );
    expect(await readPreferences()).toEqual(linked);
    await client.exec("DELETE FROM teams WHERE id = 'team'");
    expect(await readPreferences()).toEqual([
      { ...linked[0], default_team_id: null },
    ]);
    await client.exec("DELETE FROM members WHERE id = 'member'");
    expect(await readPreferences()).toEqual([]);
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);
