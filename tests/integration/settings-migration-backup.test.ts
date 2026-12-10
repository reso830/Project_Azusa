import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { closeDbContext, getDbContext } from '@/persistence/client';
import { readLatestMigrationTag, runMigrations } from '@/persistence/migrate';
import { GET } from '@/app/api/health/route';
import os from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import {
  createStartupSnapshotIfNeeded,
  getBackupSummary,
  listCompletedBackups,
} from '@/persistence/backup';

it('orders same-minute automatic backups and classifies legacy startups by local day', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f020-auto-'));
  const dbDir = path.join(root, 'db');
  const backupDir = path.join(root, 'backups');
  const markerPath = path.join(dbDir, '.azusa-last-healthy.json');
  const healthyMarker = {
    verifiedAt: '2026-12-04T00:00:00.000Z',
    appVersion: '0.5.1',
    latestMigrationTag: await readLatestMigrationTag(),
  };
  try {
    await mkdir(dbDir);
    await writeFile(path.join(dbDir, 'PG_VERSION'), '18');
    await writeFile(markerPath, JSON.stringify(healthyMarker));
    vi.stubEnv('TZ', 'America/Los_Angeles');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T00:30:00.000Z'));
    const options = { dbDir, backupDir };
    const first = await createStartupSnapshotIfNeeded(options);
    expect(first).toMatchObject({
      trigger: 'auto',
      backupId: 'backup-20261203-1630-auto',
    });
    expect(await createStartupSnapshotIfNeeded(options)).toEqual({
      trigger: 'skipped_daily_exists',
    });
    expect(await getBackupSummary(backupDir)).toMatchObject({
      lastBackupTrigger: 'auto',
      backupCount: 1,
    });
    if (first.trigger !== 'auto')
      throw new Error('Expected a completed automatic backup');

    await writeFile(markerPath, '{');
    expect(await createStartupSnapshotIfNeeded(options)).toEqual({
      trigger: 'skipped_unverified',
    });
    await writeFile(
      markerPath,
      JSON.stringify({
        ...healthyMarker,
        latestMigrationTag: '0004_team_calendar_availability',
      }),
    );
    vi.setSystemTime(new Date('2026-12-04T00:30:01.000Z'));
    expect(await createStartupSnapshotIfNeeded(options)).toMatchObject({
      trigger: 'auto',
      backupId: 'backup-20261203-1630-1-auto',
    });
    expect(
      (await listCompletedBackups(backupDir)).map(
        ({ backupId, createdAt }) => ({
          backupId,
          createdAt,
        }),
      ),
    ).toEqual([
      {
        backupId: 'backup-20261203-1630-1-auto',
        createdAt: '2026-12-04T00:30:01.000Z',
      },
      {
        backupId: 'backup-20261203-1630-auto',
        createdAt: '2026-12-04T00:30:00.000Z',
      },
    ]);

    const legacyId = 'backup-20261205-003000-000-startup';
    const legacyDir = path.join(backupDir, legacyId);
    await rename(first.backupPath, legacyDir);
    await writeFile(
      path.join(legacyDir, 'manifest.json'),
      JSON.stringify({
        ...first.manifest,
        backupId: legacyId,
        trigger: 'startup',
        createdAt: '2026-12-05T00:30:00.000Z',
      }),
    );
    await writeFile(markerPath, JSON.stringify(healthyMarker));
    // Both instants are December 4 in Los Angeles, but on different UTC dates.
    vi.setSystemTime(new Date('2026-12-04T23:30:00.000Z'));
    expect(await createStartupSnapshotIfNeeded(options)).toEqual({
      trigger: 'skipped_daily_exists',
    });
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});

it('upgrades 0004, resumes the review seed after SQL, and restores the checkpoint via CLI', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f020-upgrade-'));
  const dbDir = path.join(root, 'db');
  const backupDir = path.join(root, 'backups');
  const target = path.join(root, 'restored');
  const baseline = path.join(root, 'baseline');
  const migrationsFolder = path.resolve('src/persistence/migrations');
  const journal = JSON.parse(
    await readFile(
      path.join(migrationsFolder, 'meta', '_journal.json'),
      'utf8',
    ),
  );
  journal.entries = journal.entries.slice(0, 5);
  await mkdir(path.join(baseline, 'meta'), { recursive: true });
  await writeFile(
    path.join(baseline, 'meta', '_journal.json'),
    JSON.stringify(journal),
  );
  for (const { tag } of journal.entries as { tag: string }[]) {
    await copyFile(
      path.join(migrationsFolder, `${tag}.sql`),
      path.join(baseline, `${tag}.sql`),
    );
  }
  try {
    const client = new PGlite(dbDir);
    try {
      const db = drizzle(client);
      await runMigrations({ db, dbDir, migrationsFolder: baseline });
      await client.exec(`
        INSERT INTO trains (id, name) VALUES ('art', 'F020');
        INSERT INTO teams (id, train_id, name, sprint_offset_workdays)
          VALUES ('standup', 'art', 'Stand-up', 0), ('shifted', 'art', 'Shifted', -1), ('empty', 'art', 'Empty', 0);
        INSERT INTO pis (id, train_id, name, start_date, end_date)
          VALUES ('pi', 'art', 'PI 1', '2027-02-08', '2027-02-19');
        INSERT INTO iterations (id, pi_id, name, start_date, end_date)
          VALUES ('iteration', 'pi', 'Sprint 1', '2027-02-08', '2027-02-19');
        INSERT INTO members (id, location_id, full_name, initials, role)
          SELECT 'member', id, 'Team Member', 'TM', 'Team member' FROM locations WHERE code = 'PH';
        INSERT INTO categories (id, train_id, name, short_label, color, kind, semantic_role, default_pct)
          VALUES ('dev', 'art', 'Development', 'DEV', '#123456', 'development', 'standard', 100),
            ('training', 'art', 'Training', 'TR', '#5C7A1F', 'overhead', null, null);
        INSERT INTO trains (id, name) VALUES ('other', 'Other');
        INSERT INTO categories (id, train_id, name, short_label, color, kind)
          VALUES ('custom', 'other', 'Training', 'TR', '#123456', 'overhead'),
                 ('olive', 'other', 'Another category', 'OTHER', '#5C7A1F', 'overhead');
        INSERT INTO team_category_allocations (id, team_id, pi_id, category_id, override_pct)
          VALUES ('retained', 'standup', 'pi', 'dev', 75);
        INSERT INTO overhead_deductions (id, member_id, team_id, iteration_id, category_id, deducted_hours)
          VALUES ('deduction', 'member', 'standup', 'iteration', 'training', 2.25);
        INSERT INTO planned_overtime (id, member_id, date, duration_minutes)
          VALUES ('legacy', 'member', '2027-02-08', 30);
        INSERT INTO sprint_ceremonies (id, team_id, iteration_id, is_recurring_daily, name, duration_minutes)
          VALUES ('daily', 'standup', 'iteration', true, 'Stand-up', 15);
        INSERT INTO meetings (id, team_id, date, name, duration_minutes, whole_team)
          VALUES ('shifted-meeting', 'shifted', '2027-02-05', 'Shifted meeting', 60, true);
      `);
      const original = await client.query(
        'SELECT * FROM app_metadata ORDER BY key',
      );
      await migrate(db, { migrationsFolder });
      expect(
        (await client.query('SELECT * FROM team_pi_capacity_reviews')).rows,
      ).toEqual([]);
      await runMigrations({ db, dbDir, migrationsFolder });
      const marker = JSON.parse(
        await readFile(path.join(dbDir, '.azusa-last-healthy.json'), 'utf8'),
      );
      expect(marker.latestMigrationTag).toBe(
        await readLatestMigrationTag(migrationsFolder),
      );
      const checkpoint = await client.query(
        'SELECT * FROM app_metadata ORDER BY key',
      );
      expect(checkpoint.rows).toEqual([
        expect.objectContaining({
          key: 'f020.capacity_review_seed',
          value: { seededAt: expect.any(String), seededCount: 2 },
        }),
        ...original.rows,
      ]);
      const reviews = await client.query(
        'SELECT team_id, pi_id, review_kind, dismissed_at FROM team_pi_capacity_reviews ORDER BY team_id',
      );
      expect(reviews.rows).toEqual(
        ['shifted', 'standup'].map((team_id) => ({
          team_id,
          pi_id: 'pi',
          review_kind: 'post_fte_general_work',
          dismissed_at: null,
        })),
      );
      await runMigrations({ db, dbDir, migrationsFolder });
      expect(
        await client.query('SELECT * FROM app_metadata ORDER BY key'),
      ).toEqual(checkpoint);
      expect(
        await client.query(
          'SELECT team_id, pi_id, review_kind, dismissed_at FROM team_pi_capacity_reviews ORDER BY team_id',
        ),
      ).toEqual(reviews);
      expect(
        (
          await client.query(
            'SELECT deduction_mode, planning_style, daily_standup_minutes, velocity_rolling_window FROM teams ORDER BY id',
          )
        ).rows,
      ).toEqual(
        Array.from({ length: 3 }, () => ({
          deduction_mode: 'fixed_hours',
          planning_style: 'distributed',
          daily_standup_minutes: 15,
          velocity_rolling_window: 4,
        })),
      );
      expect(
        (
          await client.query(
            'SELECT id, team_id, override_pct FROM team_category_allocations ORDER BY team_id',
          )
        ).rows,
      ).toEqual([
        {
          id: expect.stringMatching(
            /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,
          ),
          team_id: 'empty',
          override_pct: 100,
        },
        {
          id: expect.stringMatching(
            /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,
          ),
          team_id: 'shifted',
          override_pct: 100,
        },
        { id: 'retained', team_id: 'standup', override_pct: 75 },
      ]);
      expect(
        (await client.query('SELECT id, color FROM categories ORDER BY id'))
          .rows,
      ).toEqual([
        { id: 'custom', color: '#123456' },
        { id: 'dev', color: '#123456' },
        { id: 'olive', color: '#5C7A1F' },
        { id: 'training', color: '#00B0F0' },
      ]);
      expect(
        (
          await client.query(
            'SELECT id, deducted_hours FROM overhead_deductions',
          )
        ).rows,
      ).toEqual([{ id: 'deduction', deducted_hours: 2.25 }]);
      expect(
        (
          await client.query(
            'SELECT id, kind, duration_minutes FROM planned_overtime',
          )
        ).rows,
      ).toEqual([{ id: 'legacy', kind: 'planned', duration_minutes: 30 }]);
      await client.exec(
        "INSERT INTO planned_overtime (id, member_id, date, kind, duration_minutes) VALUES ('actual', 'member', '2027-02-08', 'actual', 60);",
      );
      await expect(
        client.exec(
          "INSERT INTO planned_overtime (id, member_id, date, kind, duration_minutes) VALUES ('duplicate', 'member', '2027-02-08', 'planned', 60);",
        ),
      ).rejects.toMatchObject({
        constraint: 'planned_overtime_member_date_kind_unique',
      });
      await expect(
        client.exec(
          "UPDATE teams SET daily_standup_minutes = 5 WHERE id = 'empty';",
        ),
      ).rejects.toMatchObject({
        constraint: 'teams_daily_standup_minutes_valid',
      });
      await expect(
        client.exec(
          "INSERT INTO team_category_defaults (id, team_id, category_id, override_pct) VALUES ('invalid', 'empty', 'dev', 101);",
        ),
      ).rejects.toMatchObject({
        constraint: 'team_category_defaults_override_pct_valid',
      });
      await expect(
        client.exec(
          "INSERT INTO team_overhead_defaults (id, team_id, category_id, fixed_hours_value) VALUES ('invalid', 'empty', 'training', 2.1);",
        ),
      ).rejects.toMatchObject({
        constraint: 'team_overhead_defaults_fixed_hours_valid',
      });
      const invalidValues = [
        [
          "UPDATE teams SET planning_style = 'invalid' WHERE id = 'empty'",
          'teams_planning_style_valid',
        ],
        [
          "UPDATE teams SET velocity_rolling_window = 13 WHERE id = 'empty'",
          'teams_velocity_rolling_window_valid',
        ],
        [
          "UPDATE teams SET deduction_mode = 'fixed_days' WHERE id = 'empty'",
          'teams_deduction_mode_valid',
        ],
        [
          "INSERT INTO team_overhead_defaults (id, team_id, category_id, percent_value) VALUES ('invalid', 'empty', 'training', 101)",
          'team_overhead_defaults_percent_valid',
        ],
        [
          "INSERT INTO planned_overtime (id, member_id, date, kind, duration_minutes) VALUES ('invalid', 'member', '2027-02-08', 'invalid', 60)",
          'planned_overtime_kind_valid',
        ],
      ] as const;
      for (const [sql, constraint] of invalidValues) {
        await expect(client.exec(sql), constraint).rejects.toMatchObject({
          code: '23514',
          constraint,
        });
      }

      // Give each defaults table its own parents so no other reference can block the delete.
      await client.exec(`
        INSERT INTO teams (id, train_id, name)
          VALUES ('category-team', 'other', 'Category team'), ('overhead-team', 'other', 'Overhead team');
        INSERT INTO team_category_defaults (id, team_id, category_id, override_pct)
          VALUES ('category-default', 'category-team', 'olive', 75);
        INSERT INTO team_overhead_defaults (id, team_id, category_id, fixed_hours_value)
          VALUES ('overhead-default', 'overhead-team', 'custom', 2.25);
      `);
      const duplicateDefaults = [
        [
          "INSERT INTO team_category_defaults (id, team_id, category_id, override_pct) VALUES ('duplicate', 'category-team', 'olive', 80)",
          'team_category_defaults_unique',
        ],
        [
          "INSERT INTO team_overhead_defaults (id, team_id, category_id, percent_value) VALUES ('duplicate', 'overhead-team', 'custom', 10)",
          'team_overhead_defaults_unique',
        ],
      ] as const;
      for (const [sql, constraint] of duplicateDefaults) {
        await expect(client.exec(sql), constraint).rejects.toMatchObject({
          code: '23505',
          constraint,
        });
      }

      const referencedParents = [
        [
          "DELETE FROM teams WHERE id = 'category-team'",
          'team_category_defaults_team_id_teams_id_fk',
        ],
        [
          "DELETE FROM categories WHERE id = 'olive'",
          'team_category_defaults_category_id_categories_id_fk',
        ],
        [
          "DELETE FROM teams WHERE id = 'overhead-team'",
          'team_overhead_defaults_team_id_teams_id_fk',
        ],
        [
          "DELETE FROM categories WHERE id = 'custom'",
          'team_overhead_defaults_category_id_categories_id_fk',
        ],
      ] as const;
      for (const [sql, constraint] of referencedParents) {
        await expect(client.exec(sql), constraint).rejects.toMatchObject({
          code: '23001',
          constraint,
        });
      }
    } finally {
      await client.close();
    }

    const run = promisify(execFile);
    const cli = path.resolve('node_modules/tsx/dist/cli.mjs');
    const env = {
      ...process.env,
      AZUSA_DB_DIR: dbDir,
      AZUSA_BACKUP_DIR: backupDir,
    };
    await run(process.execPath, [cli, 'scripts/db/backup.ts'], { env });
    const restored = await run(
      process.execPath,
      [cli, 'scripts/db/restore.ts', '--from', 'latest', '--to', target],
      { env },
    );
    expect(JSON.parse(restored.stdout)).toMatchObject({
      ok: true,
      recordCount: 2,
    });
    const reopened = new PGlite(target);
    try {
      expect(
        (await reopened.query('SELECT key FROM app_metadata ORDER BY key'))
          .rows,
      ).toEqual([
        { key: 'f020.capacity_review_seed' },
        { key: 'foundation.init' },
      ]);
    } finally {
      await reopened.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 90000);

it('keeps the existing health response valid after a daily backup and restart', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f020-health-'));
  const dbDir = path.join(root, 'db');
  const backupDir = path.join(root, 'backups');
  try {
    await getDbContext({ dbDir, backupDir });
    await closeDbContext();
    const automatic = await getDbContext({ dbDir, backupDir });
    expect(automatic.startupBackup.trigger).toBe('auto');
    const response = await GET(new Request('http://localhost/api/health'));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'healthy',
      backup: {
        backupCount: 1,
        lastBackupTrigger: 'auto',
        startupBackupTrigger: 'auto',
      },
    });
    await closeDbContext();
    const sameDay = await getDbContext({ dbDir, backupDir });
    expect(sameDay.startupBackup.trigger).toBe('skipped_daily_exists');
    const restarted = await GET(new Request('http://localhost/api/health'));
    expect(restarted.status).toBe(200);
    expect(await restarted.json()).toMatchObject({
      status: 'healthy',
      backup: {
        backupCount: 1,
        lastBackupTrigger: 'auto',
        startupBackupTrigger: 'skipped_daily_exists',
      },
    });
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);
