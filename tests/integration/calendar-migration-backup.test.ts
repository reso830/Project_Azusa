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
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { runMigrations } from '@/persistence/migrate';
import { APP_VERSION } from '@/persistence/version';

const migrations = path.resolve('src/persistence/migrations');
const legacyTables = [
  'app_metadata',
  'trains',
  'teams',
  'pis',
  'iterations',
  'members',
  'member_team_assignments',
  'locations',
  'holidays',
  'absence_types',
  'absences',
  'categories',
  'team_category_allocations',
  'overhead_deductions',
  'team_pi_velocity_overrides',
];
const calendarTables = [
  'holidays',
  'holiday_suppressions',
  'planned_overtime',
  'sprint_ceremonies',
  'meetings',
  'meeting_attendees',
  'milestones',
];
const today = '2026-11-29';
let root: string;
let dbDir: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'azusa-calendar-'));
  dbDir = path.join(root, 'db');
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
}, 30000);

async function withCluster<T>(
  directory: string,
  run: (client: PGlite) => Promise<T>,
) {
  const client = new PGlite(directory);
  try {
    return await run(client);
  } finally {
    await client.close();
  }
}

async function snapshot(client: PGlite, tables: readonly string[]) {
  return Object.fromEntries(
    await Promise.all(
      tables.map(
        async (table) =>
          [
            table,
            (
              await client.query<Record<string, unknown>>(
                `SELECT * FROM "${table}" ORDER BY id`,
              )
            ).rows,
          ] as const,
      ),
    ),
  );
}

async function seedLegacy(client: PGlite) {
  await client.exec(`
    INSERT INTO trains (id, name) VALUES ('art', 'Calendar ART');
    INSERT INTO teams (id, train_id, name) VALUES ('team', 'art', 'Calendar Team');
    INSERT INTO pis (id, train_id, name, start_date, end_date)
      VALUES ('pi', 'art', 'PI', '2027-01-04', '2027-03-12');
    INSERT INTO iterations (id, pi_id, name, start_date, end_date)
      VALUES ('sprint', 'pi', 'Sprint', '2027-01-04', '2027-01-15');
    INSERT INTO locations (id, code, name, country_code, time_zone, calendar_source)
      VALUES ('loc', 'TEST-PH', 'Test Philippines', 'PH', 'Asia/Manila', 'date-holidays');
    INSERT INTO members (id, location_id, full_name, initials, role)
      VALUES ('member', 'loc', 'Calendar Member', 'CM', 'Team member');
    INSERT INTO member_team_assignments (id, member_id, team_id, start_date)
      VALUES ('assignment', 'member', 'team', '2027-01-04');
    INSERT INTO holidays (id, location_id, date, name)
      VALUES ('holiday', 'loc', '2027-01-08', 'Library holiday');
    INSERT INTO absence_types (id, code, name, color, affects_capacity)
      VALUES ('leave-type', 'F005-LEAVE', 'Test leave', '#224466', true);
    INSERT INTO absences (id, member_id, absence_type_id, date, extra_hours)
      VALUES ('legacy-absence', 'member', 'leave-type', '2027-01-05', 2);
    INSERT INTO categories (id, train_id, name, short_label, color, kind, semantic_role, default_pct)
      VALUES ('overhead', 'art', 'Overhead', 'OH', '#224466', 'overhead', null, null),
        ('dev', 'art', 'Development', 'DEV', '#446688', 'development', 'standard', 100);
    INSERT INTO team_category_allocations (id, team_id, pi_id, category_id, override_pct)
      VALUES ('allocation', 'team', 'pi', 'dev', 100);
    INSERT INTO overhead_deductions (id, member_id, team_id, iteration_id, category_id, deducted_hours, source)
      VALUES ('deduction', 'member', 'team', 'sprint', 'overhead', 1.5, 'pi_plan');
    INSERT INTO team_pi_velocity_overrides (id, team_id, pi_id, velocity)
      VALUES ('velocity', 'team', 'pi', 1.05);
  `);
}

it('preserves F004 rows and legacy extra_hours through migration 0005', async () => {
  const baseline = path.join(root, 'f004-migrations');
  await mkdir(path.join(baseline, 'meta'), { recursive: true });
  const journal = JSON.parse(
    await readFile(path.join(migrations, 'meta', '_journal.json'), 'utf8'),
  );
  journal.entries = journal.entries.slice(0, 4);
  await writeFile(
    path.join(baseline, 'meta', '_journal.json'),
    JSON.stringify(journal),
  );
  for (const { tag } of journal.entries as { tag: string }[]) {
    await copyFile(
      path.join(migrations, `${tag}.sql`),
      path.join(baseline, `${tag}.sql`),
    );
  }
  await withCluster(dbDir, async (client) => {
    const db = drizzle(client);
    await runMigrations({ db, dbDir, migrationsFolder: baseline, today });
    await seedLegacy(client);
    await runMigrations({ db, dbDir, migrationsFolder: baseline, today });
    const before = await snapshot(client, legacyTables);
    await runMigrations({ db, dbDir, today });
    const after = await snapshot(client, legacyTables);
    expect(after).toEqual({
      ...before,
      app_metadata: expect.arrayContaining([
        ...before.app_metadata!,
        expect.objectContaining({
          key: 'f020.capacity_review_seed',
          value: { seededAt: expect.any(String), seededCount: 0 },
        }),
      ]),
      teams: before.teams!.map((team) => ({
        ...team,
        deduction_mode: 'fixed_hours',
        planning_style: 'distributed',
        daily_standup_minutes: 15,
        velocity_rolling_window: 4,
      })),
      // This fixture already has its sole development-category allocation.
      team_category_allocations: before.team_category_allocations,
      categories: before.categories!.map((category) => ({
        ...category,
        workflow_id:
          category.kind === 'development' ? expect.any(String) : null,
      })),
      iterations: before.iterations!.map((iteration) => ({
        ...iteration,
        record_status: 'active',
      })),
      holidays: before.holidays!.map((holiday) => ({
        ...holiday,
        overrides_library_key: null,
      })),
    });
    expect(after.app_metadata).toHaveLength(before.app_metadata!.length + 1);
    expect(after.absences).toContainEqual(
      expect.objectContaining({ id: 'legacy-absence', extra_hours: 2 }),
    );
    expect(await snapshot(client, calendarTables.slice(1))).toEqual(
      Object.fromEntries(calendarTables.slice(1).map((table) => [table, []])),
    );
  });
}, 90000);

async function seedCalendar(client: PGlite) {
  await client.exec(`
    INSERT INTO holidays (id, location_id, date, name, source, confirmed, overrides_library_key)
      VALUES ('override', 'loc', '2027-01-09', 'Moved holiday', 'manual', false, '2027-01-08|library holiday');
    INSERT INTO holiday_suppressions (id, location_id, library_source_key, original_date, original_name)
      VALUES ('suppression', 'loc', '2027-01-12|suppressed', '2027-01-12', 'Suppressed');
    INSERT INTO planned_overtime (id, member_id, date, duration_minutes, note)
      VALUES ('overtime', 'member', '2027-01-05', 90, 'On a leave day');
    INSERT INTO sprint_ceremonies (id, team_id, iteration_id, date, name, is_recurring_daily, duration_minutes)
      VALUES ('daily', 'team', 'sprint', null, 'Daily', true, 15),
        ('planning', 'team', 'sprint', '2027-01-04', 'Planning', false, 120);
    INSERT INTO meetings (id, team_id, date, name, duration_minutes, whole_team)
      VALUES ('meeting', 'team', '2027-01-06', 'Coordination', 45, false);
    INSERT INTO meeting_attendees (id, meeting_id, member_id)
      VALUES ('attendee', 'meeting', 'member');
    INSERT INTO milestones (id, team_id, date, name)
      VALUES ('milestone', 'team', '2027-01-15', 'Release');
  `);
}

it('enforces calendar checks, identities, and foreign-key delete actions in SQL', async () => {
  await withCluster(dbDir, async (client) => {
    await runMigrations({ db: drizzle(client), dbDir, today });
    await seedLegacy(client);
    await seedCalendar(client);
    for (const table of ['planned_overtime', 'sprint_ceremonies', 'meetings']) {
      for (const minutes of [0, 10, 1455]) {
        await expect(
          client.exec(`UPDATE ${table} SET duration_minutes = ${minutes}`),
        ).rejects.toMatchObject({
          code: '23514',
          constraint: `${table}_duration_valid`,
        });
      }
    }
    for (const [statement, constraint] of [
      [
        "UPDATE sprint_ceremonies SET date = '2027-01-05' WHERE id = 'daily'",
        'sprint_ceremonies_date_valid',
      ],
      [
        "UPDATE sprint_ceremonies SET date = NULL WHERE id = 'planning'",
        'sprint_ceremonies_date_valid',
      ],
      [
        "UPDATE holidays SET source = 'company' WHERE id = 'override'",
        'holidays_override_key_valid',
      ],
      [
        "UPDATE holidays SET overrides_library_key = ' ' WHERE id = 'override'",
        'holidays_override_key_valid',
      ],
      [
        "UPDATE milestones SET scope = 'train' WHERE id = 'milestone'",
        'milestones_scope_valid',
      ],
    ]) {
      await expect(client.exec(statement!)).rejects.toMatchObject({
        code: '23514',
        constraint,
      });
    }
    for (const [statement, constraint] of [
      [
        "UPDATE sprint_ceremonies SET is_recurring_daily = true, date = NULL WHERE id = 'planning'",
        'sprint_ceremonies_daily_unique',
      ],
      [
        "INSERT INTO holidays (id, location_id, date, name, source, overrides_library_key) VALUES ('dup', 'loc', '2027-01-10', 'Duplicate', 'manual', '2027-01-08|library holiday')",
        'holidays_manual_override_key_unique',
      ],
      [
        "INSERT INTO holiday_suppressions (id, location_id, library_source_key, original_date, original_name) VALUES ('dup', 'loc', '2027-01-12|suppressed', '2027-01-12', 'Suppressed')",
        'holiday_suppressions_location_key_unique',
      ],
      [
        "INSERT INTO planned_overtime (id, member_id, date, duration_minutes) VALUES ('dup', 'member', '2027-01-05', 15)",
        'planned_overtime_member_date_kind_unique',
      ],
      [
        "INSERT INTO meeting_attendees (id, meeting_id, member_id) VALUES ('dup', 'meeting', 'member')",
        'meeting_attendees_unique',
      ],
    ]) {
      await expect(client.exec(statement!)).rejects.toMatchObject({
        code: '23505',
        constraint,
      });
    }

    const { rows } = await client.query(`
      SELECT conrelid::regclass::text AS child, confrelid::regclass::text AS parent, confdeltype AS action
      FROM pg_constraint WHERE contype = 'f' AND conrelid IN (
        'holiday_suppressions'::regclass, 'planned_overtime'::regclass, 'sprint_ceremonies'::regclass,
        'meetings'::regclass, 'meeting_attendees'::regclass, 'milestones'::regclass
      ) ORDER BY child, parent
    `);
    expect(rows).toEqual([
      { child: 'holiday_suppressions', parent: 'locations', action: 'r' },
      { child: 'meeting_attendees', parent: 'meetings', action: 'c' },
      { child: 'meeting_attendees', parent: 'members', action: 'r' },
      { child: 'meetings', parent: 'teams', action: 'r' },
      { child: 'milestones', parent: 'teams', action: 'r' },
      { child: 'planned_overtime', parent: 'members', action: 'r' },
      { child: 'sprint_ceremonies', parent: 'iterations', action: 'r' },
      { child: 'sprint_ceremonies', parent: 'teams', action: 'r' },
    ]);
    await client.exec(`
      DELETE FROM overhead_deductions;
      DELETE FROM team_pi_velocity_overrides;
      DELETE FROM team_category_allocations;
      DELETE FROM member_team_assignments;
      DELETE FROM absences;
    `);
    for (const [table, id] of [
      ['teams', 'team'],
      ['members', 'member'],
      ['iterations', 'sprint'],
    ]) {
      await expect(
        client.exec(`DELETE FROM ${table} WHERE id = '${id}'`),
      ).rejects.toMatchObject({ code: '23001' });
    }
    await client.exec("DELETE FROM meetings WHERE id = 'meeting';");
    expect(
      (await client.query('SELECT * FROM meeting_attendees')).rows,
    ).toEqual([]);
    await client.exec(
      "DELETE FROM planned_overtime; DELETE FROM members WHERE id = 'member'; DELETE FROM holidays WHERE location_id = 'loc';",
    );
    await expect(
      client.exec("DELETE FROM locations WHERE id = 'loc'"),
    ).rejects.toMatchObject({ code: '23001' });
  });
}, 90000);

it('round-trips every new calendar table and audit fields through backup and restore CLI', async () => {
  const expected = await withCluster(dbDir, async (client) => {
    await runMigrations({ db: drizzle(client), dbDir, today });
    await seedLegacy(client);
    await seedCalendar(client);
    return snapshot(client, [...calendarTables, 'absences']);
  });
  const run = (script: string, ...args: string[]) =>
    promisify(execFile)(
      process.execPath,
      [path.resolve('node_modules/tsx/dist/cli.mjs'), script, ...args],
      {
        env: {
          ...process.env,
          AZUSA_DB_DIR: dbDir,
          AZUSA_BACKUP_DIR: path.join(root, 'backups'),
        },
      },
    );
  const backup = JSON.parse((await run('scripts/db/backup.ts')).stdout);
  expect(backup).toMatchObject({ ok: true, backupPath: expect.any(String) });
  const restoredDir = path.join(root, 'restored');
  const restore = JSON.parse(
    (
      await run(
        'scripts/db/restore.ts',
        '--from',
        backup.backupPath,
        '--to',
        restoredDir,
      )
    ).stdout,
  );
  expect(restore).toMatchObject({ ok: true, restoredTo: expect.any(String) });
  expect(
    JSON.parse(
      await readFile(
        path.join(restoredDir, '.azusa-last-healthy.json'),
        'utf8',
      ),
    ),
  ).toMatchObject({ appVersion: APP_VERSION });
  await withCluster(restoredDir, async (client) => {
    expect(await snapshot(client, [...calendarTables, 'absences'])).toEqual(
      expected,
    );
  });
}, 90000);
