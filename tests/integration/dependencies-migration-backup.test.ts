import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { expect, it } from 'vitest';
import { getFoundationHealth } from '@/application/health/health-service';
import * as store from '@/application/pi-board/placement-store';
import { closeDbContext, getDbContext } from '@/persistence/client';
import {
  boardPlacements,
  externalDependencies,
  workItemDependencies,
  workItemExternalDependencies,
  workItems,
} from '@/persistence/schema';
import { EXTERNAL_DEPENDENCIES_LANE } from '@/domain/pi-board/buffers';
import { copyMigrationsThrough } from '../support/backup-fixture';

const baseline = '0013_optional_buffer_holder';
const latest = '0015_team_pi_brief';

async function snapshot(client: PGlite) {
  const { rows } = await client.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  );
  const data: Record<string, unknown[]> = {};
  for (const { tablename } of rows) {
    const name = tablename.replaceAll('"', '""');
    data[tablename] = (
      await client.query(
        `SELECT to_jsonb(t) AS row FROM public."${name}" t ORDER BY to_jsonb(t)::text`,
      )
    ).rows;
  }
  return data;
}

async function seed(client: PGlite) {
  await client.exec(`
INSERT INTO trains(id,name) VALUES ('art','Payments');
INSERT INTO teams(id,train_id,name) VALUES ('a','art','Cards'),('b','art','Checkout');
INSERT INTO pis(id,train_id,name,start_date,end_date) VALUES ('pi','art','PI 1','2027-02-08','2027-03-05');
INSERT INTO iterations(id,pi_id,name,start_date,end_date) VALUES ('s1','pi','First','2027-02-08','2027-02-19'),('s2','pi','Second','2027-02-22','2027-03-05');
INSERT INTO projects(id,train_id,name,color) VALUES ('project','art','Cards','#123456');
INSERT INTO categories(id,train_id,name,short_label,color,kind,semantic_role,default_pct)
VALUES ('cat','art','Features','Feat','#123456','development','feature',100);
UPDATE work_item_key_sequences SET last_number=2 WHERE scope='global';
INSERT INTO work_items(id,work_item_key,item_type,train_id,project_id,team_id,category_id,pi_id,sprint_id,state_id,size_sp,title,backlog_rank)
SELECT v.id,v.key,'story','art','project',v.team,'cat','pi','s1',s.id,5,v.title,1024
FROM (VALUES ('api','WI-1','a','API'),('ui','WI-2','b','UI')) v(id,key,team,title)
JOIN workflow_states s ON s.slug='new';
INSERT INTO board_instances(id,train_id,team_id,pi_id,view_type)
VALUES ('one','art','a','pi','team_pi_stories'),('two','art','b','pi','team_pi_stories');
INSERT INTO board_placements(id,board_instance_id,subject_type,subject_id,visual_lane_key,x_px,y_px)
VALUES ('old','one','work_item','api','project',25,16);
INSERT INTO buffers(id,train_id,team_id,iteration_id,category_id,size_sp,title)
VALUES ('reserve','art','a','s1','cat',3,'Unassigned reserve');
`);
}

async function checkConstraints(client: PGlite) {
  for (const update of [
    'work_item_dependencies SET from_work_item_id=to_work_item_id',
    "work_item_dependencies SET name=' '",
    "work_item_dependencies SET name=repeat('x',161)",
    "work_item_dependencies SET note=repeat('x',2001)",
    "external_dependencies SET title=' '",
    "external_dependencies SET provider=' '",
    "external_dependencies SET title=repeat('x',161)",
    "external_dependencies SET provider=repeat('x',121)",
    "external_dependencies SET contact=repeat('x',201)",
    "external_dependencies SET note=repeat('x',2001)",
    "external_dependencies SET status='late'",
    "external_dependencies SET expected_date='19/02/2027'",
    'external_dependencies SET mutation_version=0',
    "board_placements SET subject_type='unknown'",
  ])
    await expect(client.exec('UPDATE ' + update), update).rejects.toMatchObject(
      { code: '23514' },
    );
  for (const statement of [
    "INSERT INTO work_item_dependencies(id,from_work_item_id,to_work_item_id) VALUES ('dup','api','ui')",
    "INSERT INTO work_item_external_dependencies(external_dependency_id,work_item_id) VALUES ('ext','ui')",
  ])
    await expect(client.exec(statement), statement).rejects.toMatchObject({
      code: '23505',
    });
  for (const statement of [
    "UPDATE work_item_dependencies SET to_work_item_id='missing'",
    "UPDATE work_item_external_dependencies SET external_dependency_id='missing'",
    "UPDATE external_dependencies SET train_id='missing'",
    "UPDATE external_dependencies SET landing_sprint_id='missing'",
  ])
    await expect(client.exec(statement), statement).rejects.toMatchObject({
      code: '23503',
    });
  await expect(
    client.exec("DELETE FROM iterations WHERE id='s2'"),
  ).rejects.toMatchObject({
    code: '23001',
    constraint: 'external_dependencies_landing_sprint_id_iterations_id_fk',
  });
}

it('preserves populated 0013, upgrades constraints and restores all dependency rows through the CLI', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f010-'));
  const dbDir = path.join(root, 'db'),
    backupDir = path.join(root, 'backups'),
    migrationsFolder = path.join(root, 'migrations'),
    restoredDir = path.join(root, 'restored');
  const options = { dbDir, backupDir };
  try {
    await copyMigrationsThrough(migrationsFolder, baseline);
    const original = await getDbContext({ ...options, migrationsFolder });
    expect((await getFoundationHealth(options)).migrations).toMatchObject({
      latestTag: baseline,
      count: 14,
    });
    await seed(original.client);
    const before = await snapshot(original.client);

    expect(before.board_placements).toHaveLength(1);
    expect(before.buffers).toHaveLength(1);
    expect(before.external_dependencies).toBeUndefined();
    await closeDbContext();
    const { client, db } = await getDbContext(options);
    expect((await getFoundationHealth(options)).migrations).toMatchObject({
      latestTag: latest,
      count: 16,
      applied: true,
    });
    expect(await snapshot(client)).toEqual({
      ...before,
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
    });
    await db.insert(workItemDependencies).values({
      fromWorkItemId: 'api',
      toWorkItemId: 'ui',
      name: 'Contract',
      note: 'Integration',
    });
    const [external] = await db
      .insert(externalDependencies)
      .values({
        id: 'ext',
        trainId: 'art',
        title: 'Keys',
        provider: 'Bank',
        contact: 'Support',
        landingSprintId: 's2',
        expectedDate: '2027-02-19',
        note: 'Shared',
      })
      .returning();
    expect(external).toMatchObject({ mutationVersion: 1, status: 'upcoming' });
    await db.insert(workItemExternalDependencies).values(
      ['api', 'ui'].map((workItemId) => ({
        workItemId,
        externalDependencyId: 'ext',
        createdBy: 'local:test',
      })),
    );
    const tracker = {
      subjectType: 'external_dependency',
      subjectId: 'ext',
      visualLaneKey: EXTERNAL_DEPENDENCIES_LANE,
      xPx: 18,
      yPx: 16,
    } as const;
    await db.insert(boardPlacements).values([
      { ...tracker, boardInstanceId: 'one' },
      { ...tracker, boardInstanceId: 'two' },
      {
        ...tracker,
        boardInstanceId: 'two',
        subjectType: 'cross_team_mirror',
        subjectId: 'api',
        yPx: 160,
      },
    ]);
    await checkConstraints(client);
    const saved = await snapshot(client);
    await closeDbContext();
    const cli = path.resolve('node_modules/tsx/dist/cli.mjs');
    const env = {
      ...process.env,
      AZUSA_DB_DIR: dbDir,
      AZUSA_BACKUP_DIR: backupDir,
    };
    const run = promisify(execFile);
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
      expect(await snapshot(reopened)).toEqual(saved);
      await drizzle(reopened).transaction(async (tx) => {
        for (const [scope, entity] of [
          [eq(externalDependencies.trainId, 'art'), 'ART'],
          [eq(externalDependencies.landingSprintId, 's2'), 'Sprint'],
        ] as const) {
          await expect(
            store.guardExternalDependencyReferences(tx, scope, entity),
          ).rejects.toMatchObject({
            status: 409,
            message: expect.stringContaining('1 external dependency'),
          });
        }
        await store.guardExternalDependencyReferences(
          tx,
          eq(externalDependencies.landingSprintId, 's1'),
          'Sprint',
        );
        await store.invalidateExternalDependencyBoardPlacementsInTx(
          tx,
          ['ext'],
          'one',
        );
        expect(await tx.$count(boardPlacements)).toBe(3);
        await store.invalidateWorkItemBoardPlacementsInTx(tx, ['api']);
        expect(await tx.select().from(boardPlacements)).toMatchObject([
          { ...tracker, boardInstanceId: 'one' },
        ]);
        await store.invalidateExternalDependencyBoardPlacementsInTx(tx, [
          'ext',
        ]);
        expect(await tx.$count(boardPlacements)).toBe(0);
        await tx.delete(workItems).where(eq(workItems.id, 'api'));
        expect(await tx.$count(workItemDependencies)).toBe(0);
        expect(
          await tx.select().from(workItemExternalDependencies),
        ).toMatchObject([{ workItemId: 'ui' }]);
        await tx
          .delete(externalDependencies)
          .where(eq(externalDependencies.id, 'ext'));
        expect(await tx.$count(workItemExternalDependencies)).toBe(0);
        expect(await tx.$count(workItems)).toBe(1);
      });
    } finally {
      await reopened.close();
    }
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);
