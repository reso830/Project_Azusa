import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { getFoundationHealth } from '@/application/health/health-service';
import { closeDbContext, getDbContext } from '@/persistence/client';
import { copyMigrationsThrough } from '../support/backup-fixture';

const baselineTag = '0010_allow_unassigned_sprint_work_items';
const latestTag = '0015_team_pi_brief';

async function seedBaseline(client: PGlite) {
  await client.exec(`
    INSERT INTO trains (id, name) VALUES ('art', 'Payments');
    INSERT INTO teams (id, train_id, name)
      VALUES ('team-a', 'art', 'Cards'), ('team-b', 'art', 'Checkout');
    INSERT INTO pis (id, train_id, name, start_date, end_date)
      VALUES ('pi', 'art', 'PI 1', '2027-02-08', '2027-02-19');
    INSERT INTO iterations (id, pi_id, name, start_date, end_date)
      VALUES ('sprint', 'pi', 'Sprint 1', '2027-02-08', '2027-02-19');
    INSERT INTO projects (id, train_id, name, color)
      VALUES ('project', 'art', 'Saved cards', '#123456');
    INSERT INTO features (id, train_id, project_id, owning_team_id, pi_id, feature_key, name, color_token)
      VALUES ('feature', 'art', 'project', 'team-a', 'pi', 'F-1', 'Card picker', 'sky');
    INSERT INTO categories (id, train_id, name, short_label, color, kind, semantic_role, default_pct)
      VALUES ('story-category', 'art', 'Features', 'FEAT', '#123456', 'development', 'feature', 70),
             ('bug-category', 'art', 'Bugs', 'BUG', '#234567', 'development', 'maintenance_bugs', 30);
    UPDATE work_item_key_sequences SET last_number = 10 WHERE scope = 'global';
    INSERT INTO work_items (
      id, work_item_key, item_type, train_id, project_id, team_id, category_id,
      feature_id, pi_id, sprint_id, state_id, is_removed, removed_reason, size_sp,
      title, created_at, updated_at, updated_by, mutation_version
    )
    SELECT fixture.id, fixture.key, fixture.kind, 'art', 'project', fixture.team, fixture.category,
      fixture.feature, fixture.pi, fixture.sprint, states.id, fixture.removed, fixture.reason,
      fixture.sp, fixture.title, fixture.created::timestamp, '2027-02-08 10:00:00', 'local:fixture', fixture.version
    FROM (VALUES
      ('story', 'WI-2', 'story', 'team-a', 'story-category', 'feature', 'pi', 'sprint',
       'new', false, NULL, 5, 'Saved card selector', '2027-02-07 08:00:00', 4),
      ('bug', 'WI-10', 'bug', 'team-a', 'bug-category', NULL, 'pi', NULL,
       'triage', false, NULL, 2, 'Card picker fails', '2027-02-07 08:00:00', 2),
      ('removed', 'WI-3', 'bug', 'team-b', 'bug-category', NULL, NULL, NULL,
       NULL, true, 'Not reproducible', NULL, 'Intermittent error', '2027-02-07 08:00:00', 8),
      ('first', 'WI-5', 'story', 'team-a', 'story-category', NULL, NULL, NULL,
       'new', false, NULL, NULL, 'Early planning item', '2027-02-06 08:00:00', 1)
    ) AS fixture(id, key, kind, team, category, feature, pi, sprint, state, removed, reason, sp, title, created, version)
    LEFT JOIN workflow_states AS states ON states.slug = fixture.state;
    INSERT INTO work_item_checklist_items (id, work_item_id, checklist_kind, source, sort_order, label)
      VALUES ('check', 'story', 'ac', 'custom', 0, 'Display saved cards');
    INSERT INTO work_item_repro_steps (id, work_item_id, sort_order, step_text)
      VALUES ('step', 'bug', 0, 'Open checkout');
    INSERT INTO tags (id, name) VALUES ('tag', 'saved-cards');
    INSERT INTO work_item_tags (work_item_id, tag_id) VALUES ('story', 'tag');
    INSERT INTO work_item_comments (id, work_item_id, body, created_by)
      VALUES ('comment', 'bug', 'Retest on QA', 'local:fixture');
    INSERT INTO work_item_state_changes (id, work_item_id, to_state_id, changed_by)
      SELECT 'initial', 'story', id, 'local:fixture' FROM workflow_states WHERE slug = 'new';
    INSERT INTO work_item_history_events (id, work_item_id, event_type, summary, recorded_by)
      VALUES ('history', 'story', 'planning_changed', 'Assigned to Sprint 1', 'local:fixture');
  `);
}

async function readPublicRows(client: PGlite, omitRank = false) {
  const { rows: tables } = await client.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
  );
  const snapshot: Record<string, unknown[]> = {};
  for (const { tablename } of tables) {
    const identifier = `"${tablename.replaceAll('"', '""')}"`;
    const row =
      omitRank && tablename === 'work_items'
        ? "to_jsonb(item) - 'backlog_rank'"
        : 'to_jsonb(item)';
    const { rows } = await client.query<{ data: unknown }>(
      `SELECT ${row} AS data FROM public.${identifier} AS item ORDER BY (${row})::text`,
    );
    snapshot[tablename] = rows.map(({ data }) => data);
  }
  return snapshot;
}

it('backfills populated 0010 Team ranks and preserves the complete database through CLI recovery', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f008-upgrade-'));
  const dbDir = path.join(root, 'db');
  const backupDir = path.join(root, 'backups');
  const restoredDir = path.join(root, 'restored');
  const migrationsFolder = path.join(root, 'migrations');
  const options = { dbDir, backupDir };
  try {
    await copyMigrationsThrough(migrationsFolder, baselineTag);
    const original = await getDbContext({ ...options, migrationsFolder });
    expect((await getFoundationHealth(options)).migrations.latestTag).toBe(
      baselineTag,
    );
    await seedBaseline(original.client);
    const before = await readPublicRows(original.client);
    await closeDbContext();

    const { client } = await getDbContext(options);
    expect((await getFoundationHealth(options)).migrations).toMatchObject({
      applied: true,
      count: 16,
      latestTag,
    });
    expect(await readPublicRows(client, true)).toEqual({
      ...before,
      board_instances: [],
      board_placements: [],
      board_lane_layouts: [],
      buffers: [],
      external_dependencies: [],
      work_item_dependencies: [],
      work_item_external_dependencies: [],
      confidence_votes: [],
      pi_objective_features: [],
      pi_objectives: [],
      risk_history_events: [],
      risk_key_counters: [],
      risk_links: [],
      risks: [],
      vote_comments: [],
      feature_comments: [],
      feature_history_events: [],
    });
    expect(
      (
        await client.query(
          'SELECT team_id, work_item_key, backlog_rank FROM work_items ORDER BY team_id, backlog_rank',
        )
      ).rows,
    ).toEqual([
      { team_id: 'team-a', work_item_key: 'WI-5', backlog_rank: 1024 },
      { team_id: 'team-a', work_item_key: 'WI-2', backlog_rank: 2048 },
      { team_id: 'team-a', work_item_key: 'WI-10', backlog_rank: 3072 },
      { team_id: 'team-b', work_item_key: 'WI-3', backlog_rank: 1024 },
    ]);
    await expect(
      client.exec("UPDATE work_items SET backlog_rank = 1024 WHERE id = 'bug'"),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'work_items_team_backlog_rank_unique',
    });
    await expect(
      client.exec(
        "UPDATE work_items SET backlog_rank = NULL WHERE id = 'story'",
      ),
    ).rejects.toMatchObject({ code: '23502' });
    await client.exec(
      "UPDATE work_items SET backlog_rank = 4096 WHERE id = 'first'",
    );
    const saved = await readPublicRows(client);
    await closeDbContext();

    const run = promisify(execFile);
    const cli = path.resolve('node_modules/tsx/dist/cli.mjs');
    const env = {
      ...process.env,
      AZUSA_DB_DIR: dbDir,
      AZUSA_BACKUP_DIR: backupDir,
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
}, 90_000);
