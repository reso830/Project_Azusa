import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { sql } from 'drizzle-orm';
import {
  guardPiBriefReferences,
  listRisksLinkedToTargetInTx,
  reconcileIrrelevantDependencyRiskLinksInTx,
  reconcileObjectiveFeaturesForFeatureInTx,
  reconcileRiskLinksForTargetsInTx,
} from '@/application/pi-brief/brief-guards';
import { expect, it } from 'vitest';
import { getFoundationHealth } from '@/application/health/health-service';
import { closeDbContext, getDbContext } from '@/persistence/client';
import { copyMigrationsThrough } from '../support/backup-fixture';

const baseline = '0014_dependencies_delivery_flow';
const latest = '0015_team_pi_brief';
const briefTables = [
  'pi_objectives',
  'pi_objective_features',
  'confidence_votes',
  'vote_comments',
  'risk_key_counters',
  'risks',
  'risk_links',
  'risk_history_events',
];

async function snapshot(client: PGlite) {
  const { rows } = await client.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  );
  const data: Record<string, Record<string, unknown>[]> = {};
  for (const { tablename } of rows) {
    const name = tablename.replaceAll('"', '""');
    data[tablename] = (
      await client.query<Record<string, unknown>>(
        `SELECT * FROM public."${name}" t ORDER BY to_jsonb(t)::text`,
      )
    ).rows;
  }
  return data;
}

async function seedLegacy(client: PGlite) {
  await client.exec(`
    INSERT INTO trains(id,name) VALUES ('art','Payments');
    INSERT INTO teams(id,train_id,name) VALUES ('a','art','Cards'),('b','art','Checkout');
    INSERT INTO pis(id,train_id,name,start_date,end_date) VALUES ('pi','art','PI 1','2027-02-08','2027-03-05');
    INSERT INTO iterations(id,pi_id,name,start_date,end_date)
    VALUES ('s1','pi','First','2027-02-08','2027-02-19'),('s2','pi','Second','2027-02-22','2027-03-05');
    INSERT INTO projects(id,train_id,name,color) VALUES ('project','art','Cards','#123456');
    INSERT INTO features(id,train_id,project_id,owning_team_id,pi_id,feature_key,name,color_token)
    VALUES ('feature','art','project','a','pi','F-1','Payment API','sky');
    INSERT INTO categories(id,train_id,name,short_label,color,kind,semantic_role,default_pct)
    VALUES ('cat','art','Features','Feat','#123456','development','feature',100);
    INSERT INTO work_items(id,work_item_key,item_type,train_id,project_id,team_id,category_id,pi_id,sprint_id,state_id,size_sp,title,backlog_rank)
    SELECT v.id,v.key,'story','art','project',v.team,'cat','pi','s1',s.id,5,v.title,1024
    FROM (VALUES ('api','WI-1','a','API'),('ui','WI-2','b','UI')) v(id,key,team,title)
    JOIN workflow_states s ON s.slug='new';
    INSERT INTO work_item_dependencies(id,from_work_item_id,to_work_item_id,name,note)
    VALUES ('edge','api','ui','Contract','Internal note');
    INSERT INTO external_dependencies(id,train_id,title,provider,expected_date,landing_sprint_id,status,note)
    VALUES ('dated','art','Keys','Bank','2027-02-15','s1','arrived','Dated note'),
           ('undated','art','Release','Vendor',NULL,'s2','upcoming','Manual note'),
           ('unscheduled','art','Approval','Legal',NULL,NULL,'upcoming','Pending note');
    INSERT INTO work_item_external_dependencies(external_dependency_id,work_item_id)
    VALUES ('dated','api'),('undated','ui');
  `);
}

async function checkBriefGuards(client: PGlite) {
  const db = drizzle(client);
  await db.transaction(async (tx) => {
    for (const scope of [
      { trainId: 'art' },
      { teamId: 'a' },
      { piId: 'pi' },
      { iterationId: 's1' },
      { iterationId: 's2' },
    ]) {
      await expect(guardPiBriefReferences(tx, scope)).rejects.toMatchObject({
        status: 409,
        code: 'CONFLICT',
      });
    }
    await guardPiBriefReferences(tx, { teamId: 'b' });
    expect(
      await listRisksLinkedToTargetInTx(tx, 'work_item', 'api'),
    ).toMatchObject([{ id: 'risk', riskKey: 'R-01' }]);
    // A Removed endpoint still retains its existing links through its Feature's PI.
    await tx.execute(
      sql`UPDATE work_items SET is_removed=true, removed_reason='duplicate', state_id=null, sprint_id=null, pi_id=null, feature_id='feature' WHERE id='api'`,
    );
    await reconcileRiskLinksForTargetsInTx(
      tx,
      'work_item',
      ['api'],
      'tester',
      'Still in scope',
      'moved',
    );
    expect(
      await listRisksLinkedToTargetInTx(tx, 'work_item', 'api'),
    ).toHaveLength(1);
    await reconcileIrrelevantDependencyRiskLinksInTx(
      tx,
      ['edge'],
      ['dated'],
      'tester',
      'Still in scope',
    );
    expect(
      await listRisksLinkedToTargetInTx(tx, 'internal_dependency', 'edge'),
    ).toHaveLength(1);
    await expect(
      reconcileIrrelevantDependencyRiskLinksInTx(
        tx,
        ['edge'],
        ['dated'],
        'tester',
        'Invalid mixed pre-delete cleanup',
        'api',
      ),
    ).rejects.toThrow(/remove internal dependency risk links unconditionally/);
    expect(
      await listRisksLinkedToTargetInTx(tx, 'external_dependency', 'dated'),
    ).toHaveLength(1);
    await reconcileIrrelevantDependencyRiskLinksInTx(
      tx,
      [],
      ['dated'],
      'tester',
      'Last association removed',
      'api',
    );
    expect(
      await listRisksLinkedToTargetInTx(tx, 'external_dependency', 'dated'),
    ).toHaveLength(0);
    await tx.execute(sql`UPDATE work_items SET feature_id=null WHERE id='api'`);
    await reconcileIrrelevantDependencyRiskLinksInTx(
      tx,
      ['edge'],
      [],
      'tester',
      'Endpoint moved',
    );
    await reconcileRiskLinksForTargetsInTx(
      tx,
      'work_item',
      ['api'],
      'tester',
      'Item moved',
      'moved',
    );
    expect(
      await listRisksLinkedToTargetInTx(tx, 'internal_dependency', 'edge'),
    ).toHaveLength(0);
    expect(
      await listRisksLinkedToTargetInTx(tx, 'work_item', 'api'),
    ).toHaveLength(0);
    expect(
      await listRisksLinkedToTargetInTx(tx, 'iteration', 's2'),
    ).toHaveLength(1);
    expect(
      (
        await tx.execute(
          sql`SELECT mutation_version FROM risks WHERE id='risk'`,
        )
      ).rows,
    ).toEqual([{ mutation_version: 4 }]);
    expect(
      (
        await tx.execute(
          sql`SELECT id FROM risk_history_events WHERE risk_id='risk' AND event_type='links_changed' AND created_by='tester'`,
        )
      ).rows,
    ).toHaveLength(3);
    await tx.execute(
      sql`UPDATE features SET owning_team_id='b' WHERE id='feature'`,
    );
    await reconcileObjectiveFeaturesForFeatureInTx(tx, 'feature');
    expect(
      (
        await tx.execute(
          sql`SELECT * FROM pi_objective_features WHERE feature_id='feature'`,
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      (await tx.execute(sql`SELECT id FROM pi_objectives WHERE id='objective'`))
        .rows,
    ).toHaveLength(1);
  });
}

async function checkBrief(client: PGlite) {
  await client.exec(`
    INSERT INTO pi_objectives(id,team_id,pi_id,text,commitment,bv_planned)
    VALUES ('objective','a','pi','Enable checkout','committed',10);
    INSERT INTO pi_objective_features(objective_id,feature_id) VALUES ('objective','feature');
    INSERT INTO confidence_votes(id,team_id,pi_id,count_1,count_2,count_3,count_4,count_5,is_current)
    VALUES ('previous','a','pi',0,1,0,0,0,false),('current','a','pi',0,0,2,5,1,true);
    INSERT INTO vote_comments(id,team_id,pi_id,text) VALUES ('comment','a','pi','Check availability');
    INSERT INTO teams(id,train_id,name) VALUES ('temp-team','art','Temporary');
    INSERT INTO pis(id,train_id,name,start_date,end_date) VALUES ('temp-pi','art','PI 2','2027-03-08','2027-04-02');
    INSERT INTO risk_key_counters(team_id,pi_id,next_number)
    VALUES ('a','pi',2),('temp-team','pi',3),('a','temp-pi',4);
    DELETE FROM teams WHERE id='temp-team';
    DELETE FROM pis WHERE id='temp-pi';
    INSERT INTO locations(id,code,name,country_code,time_zone,calendar_source)
    VALUES ('office','OFFICE','Office','PH','Asia/Manila','manual');
    INSERT INTO members(id,location_id,full_name,initials,role)
    VALUES ('owner','office','Sam Morales','SM','PO');
    INSERT INTO risks(id,train_id,team_id,pi_id,risk_key,title,due_sprint_id,owner_member_id)
    VALUES ('risk','art','a','pi','R-01','Partner delay','s1','owner');
    DELETE FROM members WHERE id='owner';
    INSERT INTO risk_links(id,risk_id,target_type,target_id)
    VALUES ('direct','risk','work_item','api'),('internal','risk','internal_dependency','edge'),
           ('external','risk','external_dependency','dated'),('sprint','risk','iteration','s2');
    INSERT INTO risk_history_events(id,risk_id,event_type,summary) VALUES ('history','risk','created','Raised');
  `);
  expect(
    (await client.query("SELECT owner_member_id FROM risks WHERE id='risk'"))
      .rows,
  ).toEqual([{ owner_member_id: null }]);
  await expect(
    client.exec(
      "INSERT INTO risks(id,train_id,team_id,pi_id,risk_key,title) VALUES ('duplicate','art','a','pi','R-01','Duplicate key')",
    ),
  ).rejects.toMatchObject({
    code: '23505',
    constraint: 'risks_team_pi_key_unique',
  });
  expect((await client.query('SELECT * FROM risk_key_counters')).rows).toEqual([
    { team_id: 'a', pi_id: 'pi', next_number: 2 },
  ]);
  for (const [statement, constraint] of [
    [
      "UPDATE external_dependencies SET direction='successor' WHERE id='dated'",
      'external_dependencies_outgoing_status_valid',
    ],
    ["UPDATE risks SET due_date='2027-02-19'", 'risks_due_exclusive'],
    ['UPDATE risks SET team_id=NULL', 'risks_scope_team_valid'],
    ['UPDATE pi_objectives SET bv_planned=0', 'pi_objectives_bv_planned_valid'],
    [
      'UPDATE pi_objectives SET bv_planned=11',
      'pi_objectives_bv_planned_valid',
    ],
  ] as const) {
    await expect(client.exec(statement), statement).rejects.toMatchObject({
      code: '23514',
      constraint,
    });
  }
  await expect(
    client.exec(
      "UPDATE confidence_votes SET is_current=true WHERE id='previous'",
    ),
  ).rejects.toMatchObject({
    code: '23505',
    constraint: 'confidence_votes_current_unique',
  });
  await expect(
    client.exec(
      "INSERT INTO risk_links(id,risk_id,target_type,target_id) VALUES ('dup','risk','work_item','api')",
    ),
  ).rejects.toMatchObject({ code: '23505', constraint: 'risk_links_unique' });
  await expect(
    client.exec("UPDATE pi_objective_features SET feature_id='missing'"),
  ).rejects.toMatchObject({ code: '23503' });
}

it('upgrades populated 0014 without data loss and restores all PI Brief tables via the CLI', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f011-'));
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
      count: 15,
    });
    await seedLegacy(original.client);
    const before = await snapshot(original.client);
    await closeDbContext();
    const { client } = await getDbContext(options);
    expect((await getFoundationHealth(options)).migrations).toMatchObject({
      latestTag: latest,
      count: 16,
      applied: true,
    });
    expect(before.external_dependencies).toHaveLength(3);
    expect(await snapshot(client)).toEqual({
      ...before,
      ...Object.fromEntries(briefTables.map((table) => [table, []])),
      external_dependencies: expect.arrayContaining(
        before.external_dependencies!.map((row) => ({
          ...row,
          direction: 'predecessor',
          landing_sprint_manual: row.landing_sprint_id !== null,
          last_arrived_at: null,
        })),
      ),
    });
    await checkBrief(client);
    const saved = await snapshot(client);
    expect(saved.external_dependencies).toHaveLength(3);
    for (const table of briefTables)
      expect(saved[table]?.length, table).toBeGreaterThan(0);
    // Allow-list physical columns so future actor or voter fields cannot slip in.
    expect(Object.keys(saved.confidence_votes![0]!).sort()).toEqual(
      [
        'id',
        'team_id',
        'pi_id',
        'step',
        'count_1',
        'count_2',
        'count_3',
        'count_4',
        'count_5',
        'is_current',
        'recorded_at',
      ].sort(),
    );
    expect(Object.keys(saved.vote_comments![0]!).sort()).toEqual(
      ['id', 'team_id', 'pi_id', 'step', 'score', 'text', 'created_at'].sort(),
    );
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
      await checkBriefGuards(reopened);
    } finally {
      await reopened.close();
    }
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);
