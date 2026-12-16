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
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import {
  applySampleCatalog,
  createCategory,
  updateCategory,
} from '@/application/categories/category-service';
import { getFoundationHealth } from '@/application/health/health-service';
import {
  createTrain,
  deleteTrain,
} from '@/application/organization/organization-service';
import { ensureDefaultWorkflowsForTrain } from '@/application/work-items/workflow-seed-service';
import {
  CANONICAL_WORKFLOW_DEFINITIONS,
  CANONICAL_WORKFLOW_STATES,
} from '@/domain/work-items/constants';
import { closeDbContext, getDbContext } from '@/persistence/client';
import {
  categories,
  workflows,
  workflowStateOrder,
} from '@/persistence/schema';

const migrations = path.resolve('src/persistence/migrations');
const baselineTag = '0008_project_feature_registry';
const latestTag = '0010_allow_unassigned_sprint_work_items';
const actor = 'local:f007-test';

const workItemTables = [
  'tags',
  'work_item_checklist_items',
  'work_item_checklist_templates',
  'work_item_comments',
  'work_item_history_events',
  'work_item_key_sequences',
  'work_item_repro_steps',
  'work_item_state_changes',
  'work_item_tags',
  'work_item_team_changes',
  'work_items',
  'workflow_state_order',
  'workflow_states',
  'workflows',
];

async function copyBaseline(folder: string) {
  const journal = JSON.parse(
    await readFile(path.join(migrations, 'meta', '_journal.json'), 'utf8'),
  ) as {
    entries: { tag: string }[];
  };
  const baselineIndex = journal.entries.findIndex(
    ({ tag }) => tag === baselineTag,
  );
  expect(baselineIndex).toBeGreaterThanOrEqual(0);
  const entries = journal.entries.slice(0, baselineIndex + 1);
  await mkdir(path.join(folder, 'meta'), { recursive: true });
  await writeFile(
    path.join(folder, 'meta', '_journal.json'),
    JSON.stringify({ ...journal, entries }),
  );
  await Promise.all(
    entries.map(({ tag }) =>
      copyFile(
        path.join(migrations, `${tag}.sql`),
        path.join(folder, `${tag}.sql`),
      ),
    ),
  );
}

async function readPublicRows(
  client: PGlite,
  legacyTables?: readonly string[],
) {
  const tables =
    legacyTables ??
    (
      await client.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
      )
    ).rows.map(({ tablename }) => tablename);
  const entries = [];
  for (const table of tables) {
    const identifier = `"${table.replaceAll('"', '""')}"`;
    const projection =
      legacyTables && table === 'categories'
        ? "to_jsonb(source) - 'workflow_id'"
        : 'to_jsonb(source)';
    const { rows } = await client.query<{ row_data: Record<string, unknown> }>(
      `SELECT ${projection} AS row_data FROM public.${identifier} AS source ORDER BY (${projection})::text`,
    );
    entries.push([table, rows.map(({ row_data }) => row_data)] as const);
  }
  return Object.fromEntries(entries);
}

async function seedBaseline(client: PGlite) {
  await client.exec(`
    INSERT INTO trains (id, name, record_status)
      VALUES ('art', 'Payments', 'active'), ('former-art', 'Legacy', 'archived');
    INSERT INTO teams (id, train_id, name, record_status)
      VALUES ('team', 'art', 'Palawan', 'active'), ('former-team', 'former-art', 'Cebu', 'archived');
    INSERT INTO pis (id, train_id, name, start_date, end_date)
      VALUES ('pi', 'art', 'PI 1', '2027-02-08', '2027-02-19');
    INSERT INTO iterations (id, pi_id, name, start_date, end_date)
      VALUES ('sprint', 'pi', 'Sprint 1', '2027-02-08', '2027-02-19');
    INSERT INTO members (id, location_id, full_name, initials, role)
      SELECT '61daaf34-dacf-413c-8691-0797a3ce40ab', id, 'Sam Morales', 'SM', 'SM'
      FROM locations WHERE code = 'PH';
    INSERT INTO member_team_assignments (id, member_id, team_id, start_date)
      VALUES ('assignment', '61daaf34-dacf-413c-8691-0797a3ce40ab', 'team', '2027-02-08');
    INSERT INTO app_metadata (id, key, value)
      VALUES ('03c6ad6e-2651-4ad5-8007-121f9317e69b', 'local_operator_member_id', '{"memberId":"61daaf34-dacf-413c-8691-0797a3ce40ab"}');
    INSERT INTO member_preferences (id, member_id, home_time_zone, default_team_id)
      VALUES ('preferences', '61daaf34-dacf-413c-8691-0797a3ce40ab', 'Asia/Manila', 'team');
    INSERT INTO categories (id, train_id, name, short_label, color, kind, semantic_role, default_pct, record_status)
      VALUES ('story-category', 'art', 'Features', 'FEAT', '#123456', 'development', 'feature', 60, 'active'),
             ('light-category', 'art', 'Enablers', 'EN', '#123456', 'development', 'standard', 15, 'active'),
             ('bug-category', 'art', 'Bugs', 'BUG', '#123456', 'development', 'maintenance_bugs', 25, 'active'),
             ('overhead', 'art', 'Training', 'TR', '#123456', 'overhead', NULL, NULL, 'active'),
             ('former-bug-category', 'former-art', 'Old Bugs', 'OB', '#123456', 'development', 'maintenance_bugs', 100, 'archived');
    INSERT INTO team_category_allocations (id, team_id, pi_id, category_id, override_pct)
      VALUES ('allocation', 'team', 'pi', 'story-category', 65);
    INSERT INTO milestones (id, team_id, date, name)
      VALUES ('milestone', 'team', '2027-02-19', 'Release');
    INSERT INTO projects (id, train_id, name, color)
      VALUES ('project', 'art', 'Saved Payments', '#2F62C8'),
             ('former-project', 'former-art', 'Legacy Payments', '#2F62C8');
    INSERT INTO feature_key_sequences (train_id, last_number) VALUES ('art', 12);
    INSERT INTO features (id, train_id, project_id, owning_team_id, pi_id, feature_key, name, color_token)
      VALUES ('feature', 'art', 'project', 'team', 'pi', 'F-12', 'Saved cards', 'sky');
    INSERT INTO feature_estimate_revisions (id, feature_id, revision_number, estimate_value, estimate_unit)
      VALUES ('initial', 'feature', 1, 15, 'days'), ('refined', 'feature', 2, 4.35, 'weeks');
  `);
}

async function expectSeededWorkflows(client: PGlite, trainId: string) {
  const { rows } = await client.query(
    `SELECT w.kind, w.name, target.slug AS target,
            array_agg(s.slug ORDER BY o.sort_order) AS states,
            array_agg(o.sort_order ORDER BY o.sort_order) AS positions
     FROM workflows w
     JOIN workflow_states target ON target.id = w.target_state_id
     JOIN workflow_state_order o ON o.workflow_id = w.id
     JOIN workflow_states s ON s.id = o.state_id
     WHERE w.train_id = $1
     GROUP BY w.id, target.slug
     ORDER BY w.kind`,
    [trainId],
  );
  expect(rows).toEqual(
    [...CANONICAL_WORKFLOW_DEFINITIONS]
      .reverse()
      .map(({ kind, name, stateSlugs, targetStateSlug }) => ({
        kind,
        name,
        target: targetStateSlug,
        states: stateSlugs,
        positions: stateSlugs.map((_, index) => index),
      })),
  );
}

async function insertStory(client: PGlite, id: string) {
  // Exercise the persisted counter without depending on the Phase 03 creation service.
  const {
    rows: [row],
  } = await client.query<{ work_item_key: string }>(
    `WITH next_key AS (
      UPDATE work_item_key_sequences SET last_number = last_number + 1
      WHERE scope = 'global' RETURNING last_number
    )
    INSERT INTO work_items
      (id, work_item_key, item_type, train_id, project_id, team_id, feature_id,
       category_id, pi_id, sprint_id, owner_id, state_id, size_sp, title, milestone_id)
    SELECT $1, 'WI-' || next_key.last_number, 'story', 'art', 'project', 'team', 'feature',
       'story-category', 'pi', 'sprint', '61daaf34-dacf-413c-8691-0797a3ce40ab',
       workflow_states.id, 5, 'Saved card selector', 'milestone'
    FROM next_key CROSS JOIN workflow_states WHERE workflow_states.slug = 'new'
    RETURNING work_item_key`,
    [id],
  );
  return row?.work_item_key;
}

async function seedWorkItemRecords(client: PGlite) {
  expect(await insertStory(client, 'story')).toBe('WI-1');
  await client.exec(`
    WITH next_key AS (
      UPDATE work_item_key_sequences SET last_number = last_number + 1
      WHERE scope = 'global' RETURNING last_number
    )
    INSERT INTO work_items
      (id, work_item_key, item_type, train_id, project_id, team_id, category_id,
       state_id, title, bug_severity, bug_environment, bug_root_cause_type,
       created_by_duplicate, related_source_item_id, mutation_version)
    SELECT 'bug', 'WI-' || last_number, 'bug', 'art', 'project', 'team', 'bug-category',
       workflow_states.id, 'Card fails to load', 's2', 'qa', 'code', true, 'story', 3
    FROM next_key CROSS JOIN workflow_states WHERE workflow_states.slug = 'triage';
    INSERT INTO work_item_repro_steps (id, work_item_id, sort_order, step_text)
      VALUES ('step', 'bug', 0, 'Open the saved-card selector');
    INSERT INTO work_item_checklist_templates (id, team_id, layout_kind, checklist_kind, sort_order, label)
      VALUES ('template', 'team', 'bug', 'dod', 0, 'Retest with a saved card');
    INSERT INTO work_item_checklist_items (id, work_item_id, checklist_kind, source, sort_order, label, status)
      VALUES ('check', 'bug', 'dod', 'template', 0, 'Retest with a saved card', 'na');
    INSERT INTO tags (id, name) VALUES ('tag', 'saved-cards');
    INSERT INTO work_item_tags (work_item_id, tag_id) VALUES ('bug', 'tag');
    INSERT INTO work_item_comments (id, work_item_id, body, created_by)
      VALUES ('comment', 'bug', 'Retest on QA', 'local:f007-test');
    INSERT INTO work_item_state_changes (id, work_item_id, to_state_id, changed_by)
      SELECT 'initial', 'bug', id, 'local:f007-test' FROM workflow_states WHERE slug = 'triage';
    INSERT INTO work_item_state_changes (id, work_item_id, from_state_id, to_is_removed, reason, changed_by)
      SELECT 'removed', 'bug', id, true, 'Not reproducible', 'local:f007-test' FROM workflow_states WHERE slug = 'triage';
    INSERT INTO work_item_team_changes
      (id, work_item_id, from_train_id, from_team_id, to_train_id, to_team_id,
       from_project_id, to_project_id, cleared_feature_key, cleared_feature_name, changed_by)
      VALUES ('moved', 'bug', 'former-art', 'former-team', 'art', 'team',
              'former-project', 'project', 'F-3', 'Prior Feature', 'local:f007-test');
    INSERT INTO work_item_history_events (id, work_item_id, event_type, summary, payload_json, recorded_by)
      VALUES ('converted', 'bug', 'type_changed', 'Converted Story to Bug',
              '{"fromType":"story","toType":"bug","fromCategoryName":"Features","toCategoryName":"Bugs","droppedSnapshot":{"userStory":{"asA":"Card holder"}}}',
              'local:f007-test');
  `);
}

it('upgrades a populated 0008 database and round-trips the complete F007 data through the backup and restore CLI', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f007-upgrade-'));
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
    await seedBaseline(original.client);
    const before = await readPublicRows(original.client);
    expect(before.categories).toHaveLength(5);
    expect(before.feature_estimate_revisions).toHaveLength(2);
    await closeDbContext();

    const upgraded = await getDbContext(options);
    expect(upgraded.startupBackup.trigger).toBe('auto');
    expect((await getFoundationHealth(options)).migrations).toMatchObject({
      applied: true,
      count: 11,
      latestTag,
    });
    expect(await readPublicRows(upgraded.client, Object.keys(before))).toEqual(
      before,
    );
    expect(
      (
        await upgraded.client.query(
          'SELECT id, slug, name, state_type AS "stateType", color, is_system_seed AS "isSystemSeed" FROM workflow_states ORDER BY id',
        )
      ).rows,
    ).toEqual(
      CANONICAL_WORKFLOW_STATES.map((state) => ({
        ...state,
        isSystemSeed: true,
      })),
    );
    await expectSeededWorkflows(upgraded.client, 'art');
    await expectSeededWorkflows(upgraded.client, 'former-art');
    expect(
      (
        await upgraded.client.query(
          `SELECT c.id, w.kind, w.train_id
       FROM categories c LEFT JOIN workflows w ON w.id = c.workflow_id
       ORDER BY c.id`,
        )
      ).rows,
    ).toEqual([
      { id: 'bug-category', kind: 'bug', train_id: 'art' },
      { id: 'former-bug-category', kind: 'bug', train_id: 'former-art' },
      { id: 'light-category', kind: 'delivery', train_id: 'art' },
      { id: 'overhead', kind: null, train_id: null },
      { id: 'story-category', kind: 'delivery', train_id: 'art' },
    ]);
    expect(
      (
        await upgraded.client.query(
          'SELECT scope, last_number FROM work_item_key_sequences',
        )
      ).rows,
    ).toEqual([{ scope: 'global', last_number: 0 }]);
    await seedWorkItemRecords(upgraded.client);
    await upgraded.client.exec(
      "UPDATE work_items SET owner_id = NULL WHERE id = 'story'",
    );
    const saved = await readPublicRows(upgraded.client);
    expect(
      Object.keys(saved)
        .filter((table) => !Object.hasOwn(before, table))
        .sort(),
    ).toEqual(workItemTables);
    for (const table of workItemTables)
      expect(saved[table]?.length, table).toBeGreaterThan(0);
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

    const live = new PGlite(options.dbDir);
    try {
      expect(await insertStory(live, 'after-backup')).toBe('WI-3');
      await live.exec("DELETE FROM work_items WHERE id = 'after-backup'");
      expect(await insertStory(live, 'after-delete')).toBe('WI-4');
    } finally {
      await live.close();
    }

    const restored = await run(
      process.execPath,
      [cli, 'scripts/db/restore.ts', '--from', backupId, '--to', restoredDir],
      { env },
    );
    expect(JSON.parse(restored.stdout)).toMatchObject({ ok: true, backupId });
    const reopened = new PGlite(restoredDir);
    try {
      expect(await readPublicRows(reopened)).toEqual(saved);
      expect(await insertStory(reopened, 'after-restore')).toBe('WI-3');
      for (const statement of [
        "UPDATE work_items SET size_sp = 4 WHERE id = 'story'",
        "UPDATE work_items SET is_removed = true WHERE id = 'story'",
        "UPDATE work_items SET state_id = NULL WHERE id = 'story'",
        "UPDATE work_items SET is_removed = true, state_id = NULL, removed_reason = ' ' WHERE id = 'story'",
        "UPDATE work_items SET pi_id = NULL WHERE id = 'story'",
        "UPDATE work_items SET bug_severity = 's1' WHERE id = 'story'",
        "UPDATE work_items SET user_story_as_a = 'Operator' WHERE id = 'bug'",
        "UPDATE work_item_checklist_templates SET layout_kind = 'light_story', checklist_kind = 'dor'",
        "UPDATE work_item_state_changes SET from_is_removed = true WHERE id = 'removed'",
        "UPDATE work_item_state_changes SET to_is_removed = true WHERE id = 'initial'",
        "UPDATE tags SET name = 'Invalid Name'",
        'UPDATE work_item_key_sequences SET last_number = -1',
      ]) {
        await expect(reopened.exec(statement), statement).rejects.toMatchObject(
          { code: '23514' },
        );
      }
      for (const statement of [
        "DELETE FROM tags WHERE id = 'tag'",
        "DELETE FROM projects WHERE id = 'former-project'",
        "DELETE FROM features WHERE id = 'feature'",
      ]) {
        await expect(reopened.exec(statement), statement).rejects.toMatchObject(
          { code: '23001' },
        );
      }
      await reopened.exec("DELETE FROM work_items WHERE id = 'story'");
      expect(
        (
          await reopened.query(
            "SELECT related_source_item_id, created_by_duplicate, mutation_version FROM work_items WHERE id = 'bug'",
          )
        ).rows,
      ).toEqual([
        {
          related_source_item_id: null,
          created_by_duplicate: true,
          mutation_version: 3,
        },
      ]);
      await reopened.exec("DELETE FROM work_items WHERE id = 'bug'");
      const afterDelete = await readPublicRows(reopened);
      for (const table of [
        'work_item_checklist_items',
        'work_item_comments',
        'work_item_history_events',
        'work_item_repro_steps',
        'work_item_state_changes',
        'work_item_tags',
        'work_item_team_changes',
      ])
        expect(afterDelete[table], table).toEqual([]);
      expect(afterDelete.work_item_checklist_templates).toEqual(
        saved.work_item_checklist_templates,
      );
      expect(afterDelete.work_item_key_sequences?.[0]?.last_number).toBe(3);
    } finally {
      await reopened.close();
    }
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);

it('seeds new ARTs, binds categories through existing write paths, and permits deleting an empty ART', async () => {
  const root = await mkdtemp(
    path.join(os.tmpdir(), 'azusa-f007-workflow-seeds-'),
  );
  try {
    const { db, client } = await getDbContext({
      dbDir: path.join(root, 'db'),
      backupDir: path.join(root, 'backups'),
    });
    const train = await createTrain(db, { name: 'New ART' }, { actor });
    await expectSeededWorkflows(client, train.id);
    const seeded = await db
      .select()
      .from(workflows)
      .where(eq(workflows.trainId, train.id));
    expect(seeded).toHaveLength(2);
    expect(
      seeded.every(
        (workflow) =>
          workflow.createdBy === actor && workflow.updatedBy === actor,
      ),
    ).toBe(true);
    await db.transaction((tx) =>
      ensureDefaultWorkflowsForTrain(tx, train.id, 'local:retry'),
    );
    expect(
      await db.select().from(workflows).where(eq(workflows.trainId, train.id)),
    ).toEqual(seeded);
    await expectSeededWorkflows(client, train.id);

    const category = await createCategory(db, {
      trainId: train.id,
      name: 'Changeable',
      shortLabel: 'CHG',
      color: '#123456',
      kind: 'development',
      semanticRole: 'standard',
    });
    const workflowId = async () =>
      (
        await db
          .select({ workflowId: categories.workflowId })
          .from(categories)
          .where(eq(categories.id, category.id))
      )[0]?.workflowId;
    expect(await workflowId()).toBe(
      seeded.find(({ kind }) => kind === 'delivery')?.id,
    );
    await updateCategory(db, category.id, { semanticRole: 'maintenance_bugs' });
    expect(await workflowId()).toBe(
      seeded.find(({ kind }) => kind === 'bug')?.id,
    );
    await updateCategory(db, category.id, { kind: 'overhead' });
    expect(await workflowId()).toBeNull();
    await updateCategory(db, category.id, {
      kind: 'development',
      semanticRole: 'feature',
    });
    expect(await workflowId()).toBe(
      seeded.find(({ kind }) => kind === 'delivery')?.id,
    );

    const sample = await createTrain(db, { name: 'Sample ART' }, { actor });
    await applySampleCatalog(db, { trainId: sample.id }, { actor });
    const bindings = await db
      .select({ role: categories.semanticRole, kind: workflows.kind })
      .from(categories)
      .leftJoin(workflows, eq(categories.workflowId, workflows.id))
      .where(eq(categories.trainId, sample.id));
    expect(bindings).toHaveLength(7);
    for (const { role, kind } of bindings) {
      expect(kind).toBe(
        role === null ? null : role === 'maintenance_bugs' ? 'bug' : 'delivery',
      );
    }

    const empty = await createTrain(db, { name: 'Empty ART' }, { actor });
    const emptyWorkflows = await db
      .select({ id: workflows.id })
      .from(workflows)
      .where(eq(workflows.trainId, empty.id));
    expect(emptyWorkflows).toHaveLength(2);
    await deleteTrain(db, empty.id);
    expect(
      await db.select().from(workflows).where(eq(workflows.trainId, empty.id)),
    ).toEqual([]);
    for (const workflow of emptyWorkflows) {
      expect(
        await db
          .select()
          .from(workflowStateOrder)
          .where(eq(workflowStateOrder.workflowId, workflow.id)),
      ).toEqual([]);
    }
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);
