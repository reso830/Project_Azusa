import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { expect, it, vi } from 'vitest';
import { getFoundationHealth } from '@/application/health/health-service';
import * as store from '@/application/pi-board/placement-store';
import { readTeamPiPlannedSp } from '@/application/pi-board/planned-sp';
import { closeDbContext, getDbContext } from '@/persistence/client';
import {
  boardPlacements,
  boardLaneLayouts,
  buffers,
  featureComments,
  featureHistoryEvents,
} from '@/persistence/schema';
import { copyMigrationsThrough } from '../support/backup-fixture';

const baseline = '0011_team_backlog_ranking';
const latest = '0015_team_pi_brief';
const newTables = [
  'board_instances',
  'board_lane_layouts',
  'board_placements',
  'buffers',
  'feature_comments',
  'feature_history_events',
];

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

// Use the historical SQL shape so future demo seed changes cannot depend on 0012.
async function seed(client: PGlite) {
  await client.exec(`
INSERT INTO trains(id,name) VALUES ('art','Payments');
INSERT INTO teams(id,train_id,name) VALUES ('team','art','Cards');
INSERT INTO members(id,location_id,full_name,initials,role) SELECT 'holder',id,'Sam Lee','SL','Team member' FROM locations WHERE code='PH';
INSERT INTO member_team_assignments(id,member_id,team_id,start_date) VALUES ('assignment','holder','team','2026-01-01');
INSERT INTO pis(id,train_id,name,start_date,end_date) VALUES ('pi','art','PI 1','2027-02-08','2027-03-05');
INSERT INTO iterations(id,pi_id,name,start_date,end_date) VALUES ('s1','pi','First','2027-02-08','2027-02-19'),('s2','pi','Second','2027-02-22','2027-03-05');
INSERT INTO projects(id,train_id,name,color) VALUES ('project','art','Cards','#123456');
INSERT INTO features(id,train_id,project_id,owning_team_id,pi_id,feature_key,name,color_token) VALUES ('feature','art','project','team','pi','F-1','Checkout','sky');
INSERT INTO categories(id,train_id,name,short_label,color,kind,semantic_role,default_pct,record_status) VALUES
 ('cat','art','Features','Feat','#123456','development','feature',100,'active'),
 ('old','art','Legacy','Old','#234567','development','standard',0,'archived');
UPDATE work_item_key_sequences SET last_number=3 WHERE scope='global';
INSERT INTO work_items(id,work_item_key,item_type,train_id,project_id,team_id,category_id,feature_id,pi_id,sprint_id,state_id,size_sp,title,backlog_rank,commitment_type)
SELECT v.id,v.key,'story','art','project','team',v.category,'feature','pi','s1',s.id,v.sp,'Checkout',v.rank,v.commitment
FROM (VALUES ('story','WI-1','cat',5,1024,'committed'),('stretch','WI-2','old',3,2048,'stretch')) v(id,key,category,sp,rank,commitment)
JOIN workflow_states s ON s.slug='new';
INSERT INTO work_items(id,work_item_key,item_type,train_id,project_id,team_id,category_id,pi_id,sprint_id,is_removed,removed_reason,size_sp,title,backlog_rank)
VALUES ('removed','WI-3','bug','art','project','team','cat','pi','s1',true,'Not reproducible',8,'Removed bug',3072);
INSERT INTO work_item_comments(id,work_item_id,body) VALUES ('comment','story','Keep this comment');
`);
}

async function checkConstraints(client: PGlite) {
  for (const update of [
    "board_instances SET view_type='bad'",
    'board_instances SET team_id=NULL',
    'board_lane_layouts SET height_px=119',
    'board_placements SET x_px=-233',
    'board_placements SET y_px=-1',
    'buffers SET size_sp=0',
    "buffers SET status='bad'",
    'buffers SET mutation_version=0',
    "feature_comments SET body=' '",
    "feature_history_events SET event_type='bad'",
  ])
    await expect(client.exec('UPDATE ' + update), update).rejects.toMatchObject(
      { code: '23514' },
    );
  for (const insert of [
    "board_instances(id,train_id,team_id,pi_id,view_type) VALUES ('dup','art','team','pi','team_pi_stories')",
    "board_lane_layouts(id,board_instance_id,lane_key,height_px) SELECT 'dup',board_instance_id,lane_key,400 FROM board_lane_layouts LIMIT 1",
    "board_placements(id,board_instance_id,subject_type,subject_id,visual_lane_key,x_px,y_px) SELECT 'dup',board_instance_id,subject_type,subject_id,'project',0,0 FROM board_placements LIMIT 1",
  ])
    await expect(
      client.exec('INSERT INTO ' + insert),
      insert,
    ).rejects.toMatchObject({ code: '23505' });
  await expect(
    client.exec("UPDATE buffers SET holder_member_id='missing'"),
  ).rejects.toMatchObject({ code: '23503' });
}

it('upgrades populated 0011 and restores every original and F009 row through the CLI', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azusa-f009-'));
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
      count: 12,
    });
    await seed(original.client);
    const before = await snapshot(original.client);
    expect(before.work_items).toHaveLength(3);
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
      ...Object.fromEntries(newTables.map((name) => [name, []])),
    });

    await db.transaction(async (tx) => {
      const scope = {
        trainId: 'art',
        teamId: 'team',
        piId: 'pi',
        viewType: 'team_pi_stories',
      } as const;
      const actor = 'local:test';
      const { id: boardInstanceId } = await store.getOrCreateBoardInstance(
        tx,
        scope,
        actor,
      );
      expect((await store.getOrCreateBoardInstance(tx, scope, actor)).id).toBe(
        boardInstanceId,
      );
      const lane = { boardInstanceId, laneKey: 'project', heightPx: 320 };
      await store.upsertLaneLayout(tx, lane, actor);
      expect(
        await store.upsertLaneLayout(tx, { ...lane, heightPx: 440 }, actor),
      ).toMatchObject({ heightPx: 440 });
      const card = {
        subjectType: 'work_item',
        subjectId: 'story',
        visualLaneKey: 'project',
        xPx: 18,
        yPx: 16,
      } as const;
      await store.materializeUnplacedBoardSubjectsInTx(
        tx,
        boardInstanceId,
        [card],
        actor,
      );
      await store.upsertBoardPlacement(
        tx,
        { ...card, boardInstanceId, xPx: 45 },
        'local:editor',
      );
      await store.materializeUnplacedBoardSubjectsInTx(
        tx,
        boardInstanceId,
        [card],
        actor,
      );
      expect(await tx.select().from(boardPlacements)).toMatchObject([
        { xPx: 45, createdBy: actor, updatedBy: 'local:editor' },
      ]);
      const reserve = {
        trainId: 'art',
        teamId: 'team',
        iterationId: 's1',
        categoryId: 'cat',
        holderMemberId: 'holder',
        sizeSp: 8,
        title: 'Feature buffer',
      };
      await tx
        .insert(buffers)
        .values([reserve, { ...reserve, status: 'released' }]);
      await tx
        .insert(featureComments)
        .values({ featureId: 'feature', body: 'Discuss scope' });
      await tx.insert(featureHistoryEvents).values({
        featureId: 'feature',
        eventType: 'details_updated',
        summary: 'Updated title',
        payloadJson: { previous: 'Old title' },
      });
      await expect(
        store.guardBufferReferences(
          tx,
          eq(buffers.categoryId, 'cat'),
          'Category',
        ),
      ).rejects.toMatchObject({ status: 409 });
      const select = vi.spyOn(tx, 'select');
      try {
        const empty = await readTeamPiPlannedSp(tx, 'team', [], ['cat']);
        expect(select).not.toHaveBeenCalled();
        expect(empty).toEqual({
          plannedSpByIteration: new Map(),
          plannedSpByCategoryAndIteration: new Map([['cat', new Map()]]),
          breakdownByIteration: new Map(),
          archivedPlannedCategories: [],
        });
      } finally {
        select.mockRestore();
      }
      const planned = await readTeamPiPlannedSp(
        tx,
        'team',
        ['s1', 's2'],
        ['cat'],
      );
      expect(planned.breakdownByIteration.get('s1')).toEqual({
        plannedSp: 16,
        committedBaseSp: 13,
        stretchSp: 3,
        bufferSp: 8,
      });
      expect([...planned.plannedSpByIteration.values()]).toEqual([16, 0]);
      expect(planned.plannedSpByCategoryAndIteration.get('cat')).toEqual(
        new Map([
          ['s1', 13],
          ['s2', 0],
        ]),
      );
      expect(planned.archivedPlannedCategories).toMatchObject([
        {
          categoryId: 'old',
          categoryName: 'Legacy',
          color: '#234567',
          piPlannedSp: 3,
        },
      ]);
    });
    await checkConstraints(client);
    const saved = await snapshot(client);
    for (const name of newTables)
      expect(saved[name]?.length, name).toBeGreaterThan(0);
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
        const [card] = await tx.select().from(boardPlacements);
        const placement = {
          boardInstanceId: card!.boardInstanceId,
          visualLaneKey: 'project',
          xPx: 0,
          yPx: 20,
        };
        const [buffer] = await tx
          .select()
          .from(buffers)
          .where(eq(buffers.status, 'reserved'));
        await store.upsertBoardPlacement(
          tx,
          { ...placement, subjectType: 'buffer', subjectId: buffer!.id },
          'local:test',
        );
        await store.invalidateWorkItemBoardPlacementsInTx(tx, ['story']);
        expect(await tx.select().from(boardPlacements)).toMatchObject([
          { subjectType: 'buffer' },
        ]);
        await store.invalidateBufferBoardPlacementsInTx(tx, [buffer!.id]);
        expect(await tx.$count(boardPlacements)).toBe(0);
        const features = await store.getOrCreateBoardInstance(
          tx,
          {
            trainId: 'art',
            teamId: 'team',
            piId: 'pi',
            viewType: 'team_pi_features',
          },
          'local:test',
        );
        expect(features.id).not.toBe(placement.boardInstanceId);
        await store.upsertBoardPlacement(
          tx,
          {
            ...placement,
            boardInstanceId: features.id,
            subjectType: 'feature',
            subjectId: 'feature',
          },
          'local:test',
        );
        await store.invalidateFeatureBoardPlacementsInTx(tx, ['feature']);
        expect(await tx.$count(boardPlacements)).toBe(0);
        await store.upsertBoardPlacement(
          tx,
          { ...placement, subjectType: 'buffer', subjectId: buffer!.id },
          'local:test',
        );
        await store.cleanupProjectBoardLayoutsInTx(tx, 'project');
        expect(await tx.$count(boardPlacements)).toBe(0);
        expect(await tx.$count(boardLaneLayouts)).toBe(0);
        expect(await tx.$count(buffers)).toBe(2);
      });
    } finally {
      await reopened.close();
    }
  } finally {
    await closeDbContext();
    await rm(root, { recursive: true, force: true });
  }
}, 90000);
