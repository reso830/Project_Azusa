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
import { closeDbContext, getDbContext } from '@/persistence/client';

const migrations = path.resolve('src/persistence/migrations');
const baselineTag = '0007_preferences';
const latestTag = '0010_allow_unassigned_sprint_work_items';
const registryTables = [
  'feature_estimate_revisions',
  'feature_key_sequences',
  'features',
  'projects',
];

async function copyBaseline(target: string) {
  const journal = JSON.parse(
    await readFile(path.join(migrations, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: { tag: string }[] };
  const index = journal.entries.findIndex(({ tag }) => tag === baselineTag);
  expect(index).toBeGreaterThanOrEqual(0);
  const entries = journal.entries.slice(0, index + 1);
  await mkdir(path.join(target, 'meta'), { recursive: true });
  await writeFile(
    path.join(target, 'meta', '_journal.json'),
    JSON.stringify({ ...journal, entries }),
  );
  await Promise.all(
    entries.map(({ tag }) =>
      copyFile(
        path.join(migrations, `${tag}.sql`),
        path.join(target, `${tag}.sql`),
      ),
    ),
  );
}

async function readPublicRows(client: PGlite, names?: readonly string[]) {
  const tables =
    names ??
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

async function seedOrganization(client: PGlite) {
  await client.exec(`
    INSERT INTO trains (id, name) VALUES ('art', 'Payments'), ('other', 'Platform');
    INSERT INTO teams (id, train_id, name) VALUES ('team', 'art', 'Palawan');
    INSERT INTO pis (id, train_id, name, start_date, end_date)
      VALUES ('pi', 'art', 'PI 1', '2027-02-08', '2027-02-19');
  `);
}

async function seedRegistry(client: PGlite) {
  await client.exec(`
    INSERT INTO projects (id, train_id, name, description, color)
      VALUES ('project', 'art', 'Saved Payments', 'Stored cards', '#2F62C8');
    INSERT INTO feature_key_sequences (train_id, last_number)
      VALUES ('art', 12);
    INSERT INTO features (id, train_id, project_id, owning_team_id, pi_id, feature_key, name, target_date, color_token)
      VALUES ('feature', 'art', 'project', 'team', 'pi', 'F-12', 'Saved cards', '2027-02-19', 'sky');
    INSERT INTO feature_estimate_revisions (id, feature_id, revision_number, estimate_value, estimate_unit, note)
      VALUES ('initial', 'feature', 1, 15, 'days', NULL),
             ('refined', 'feature', 2, 4.35, 'weeks', 'Added tokenization');
  `);
}

it('upgrades a populated 0007 cluster and round-trips all registry rows through the CLI', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f006-upgrade-'));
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
    await seedOrganization(original.client);
    await original.client.exec(`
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
      INSERT INTO members (id, location_id, full_name, initials, role)
        SELECT '61daaf34-dacf-413c-8691-0797a3ce40ab', id, 'Sam Morales', 'SM', 'SM'
        FROM locations WHERE code = 'PH';
      INSERT INTO app_metadata (id, key, value)
        VALUES ('03c6ad6e-2651-4ad5-8007-121f9317e69b', 'local_operator_member_id', '{"memberId":"61daaf34-dacf-413c-8691-0797a3ce40ab"}');
      INSERT INTO member_preferences (id, member_id, home_time_zone, week_starts_on, startup_screen, default_team_id)
        VALUES ('preferences', '61daaf34-dacf-413c-8691-0797a3ce40ab', 'Asia/Manila', 'sunday', 'calendar', 'team');
    `);
    const before = await readPublicRows(original.client);
    expect(before.member_preferences).toHaveLength(1);
    expect(before.app_metadata).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'local_operator_member_id' }),
      ]),
    );
    expect(
      registryTables.filter((table) => Object.hasOwn(before, table)),
    ).toEqual([]);
    await closeDbContext();

    const upgraded = await getDbContext(options);
    expect(upgraded.startupBackup.trigger).toBe('auto');
    expect((await getFoundationHealth(options)).migrations).toMatchObject({
      applied: true,
      count: 11,
      latestTag,
    });
    expect(
      await readPublicRows(upgraded.client, [
        ...Object.keys(before),
        ...registryTables,
      ]),
    ).toEqual({
      ...before,
      categories: before.categories?.map((row) => ({
        ...row,
        workflow_id: expect.any(String),
      })),
      feature_estimate_revisions: [],
      feature_key_sequences: [],
      features: [],
      projects: [],
    });
    await seedRegistry(upgraded.client);
    const saved = await readPublicRows(upgraded.client);
    expect(saved.feature_estimate_revisions).toHaveLength(2);
    expect(saved.feature_key_sequences).toEqual([
      expect.objectContaining({ train_id: 'art', last_number: 12 }),
    ]);
    expect(saved.features).toHaveLength(1);
    expect(saved.projects).toHaveLength(1);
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

it('enforces registry SQL checks, ART-scoped uniqueness, and the two delete cascades', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f006-constraints-'));
  try {
    const { client } = await getDbContext({
      dbDir: path.join(root, 'db'),
      backupDir: path.join(root, 'backups'),
    });
    await seedOrganization(client);
    await seedRegistry(client);
    await expect(
      client.exec(`
      INSERT INTO projects (id, train_id, name, color)
        VALUES ('duplicate', 'art', ' saved payments ', '#2F62C8')
    `),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'projects_train_name_unique',
    });
    await expect(
      client.exec(`
      INSERT INTO features (id, train_id, project_id, owning_team_id, pi_id, feature_key, name, color_token)
        VALUES ('duplicate', 'art', 'project', 'team', 'pi', ' f-12 ', 'Duplicate key', 'sky')
    `),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'features_train_key_unique',
    });
    await client.exec(`
      INSERT INTO teams (id, train_id, name) VALUES ('other-team', 'other', 'Bohol');
      INSERT INTO pis (id, train_id, name, start_date, end_date)
        VALUES ('other-pi', 'other', 'PI 1', '2027-02-08', '2027-02-19');
      INSERT INTO projects (id, train_id, name, color)
        VALUES ('other-project', 'other', ' saved payments ', '#2F62C8');
      INSERT INTO features (id, train_id, project_id, owning_team_id, pi_id, feature_key, name, color_token)
        VALUES ('other-feature', 'other', 'other-project', 'other-team', 'other-pi', ' f-12 ', 'Same key', 'olive');
      INSERT INTO trains (id, name) VALUES ('empty-art', 'Empty ART');
      INSERT INTO feature_key_sequences (train_id) VALUES ('empty-art');
    `);
    for (const statement of [
      "UPDATE projects SET name = ' ' WHERE id = 'project'",
      "UPDATE projects SET color = '#abc' WHERE id = 'project'",
      "UPDATE features SET feature_key = ' ' WHERE id = 'feature'",
      "UPDATE features SET name = ' ' WHERE id = 'feature'",
      "UPDATE features SET color_token = 'unknown' WHERE id = 'feature'",
      "UPDATE features SET target_date = '02/19/2027' WHERE id = 'feature'",
      "UPDATE feature_estimate_revisions SET estimate_unit = 'hours' WHERE id = 'initial'",
      "UPDATE feature_estimate_revisions SET estimate_value = 0 WHERE id = 'initial'",
      "UPDATE feature_estimate_revisions SET estimate_value = -1 WHERE id = 'initial'",
      "UPDATE feature_estimate_revisions SET estimate_value = 'NaN' WHERE id = 'initial'",
      "UPDATE feature_estimate_revisions SET revision_number = 0 WHERE id = 'initial'",
      "UPDATE feature_key_sequences SET last_number = -1 WHERE train_id = 'art'",
    ]) {
      await expect(client.exec(statement), statement).rejects.toMatchObject({
        code: '23514',
      });
    }
    await expect(
      client.exec(`
      INSERT INTO feature_estimate_revisions (id, feature_id, revision_number, estimate_value, estimate_unit)
        VALUES ('duplicate', 'feature', 1, 15, 'days')
    `),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'feature_estimate_revisions_feature_rev_unique',
    });

    const readSequence = async (train: string) =>
      (
        await client.query(
          'SELECT last_number FROM feature_key_sequences WHERE train_id = $1',
          [train],
        )
      ).rows;
    expect(await readSequence('empty-art')).toEqual([{ last_number: 0 }]);
    for (const [table, id] of [
      ['projects', 'project'],
      ['trains', 'art'],
      ['teams', 'team'],
      ['pis', 'pi'],
    ]) {
      await expect(
        client.query(`DELETE FROM ${table} WHERE id = $1`, [id]),
      ).rejects.toMatchObject({ code: '23001' });
    }
    await client.exec("DELETE FROM features WHERE id = 'feature'");
    expect(
      (
        await client.query(
          "SELECT * FROM feature_estimate_revisions WHERE feature_id = 'feature'",
        )
      ).rows,
    ).toEqual([]);
    expect(await readSequence('art')).toEqual([{ last_number: 12 }]);

    await client.exec(`
      DELETE FROM projects WHERE id = 'project';
      DELETE FROM teams WHERE id = 'team';
      DELETE FROM pis WHERE id = 'pi';
      DELETE FROM trains WHERE id IN ('art', 'empty-art');
    `);
    expect(await readSequence('art')).toEqual([]);
    expect(await readSequence('empty-art')).toEqual([]);
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);
