import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { createBriefFixture } from '../support/pi-brief-fixture';
import { createInternalDependency } from '@/application/dependencies/dependency-service';
import { createExternalDependency } from '@/application/dependencies/external-dependency-service';
import { createPiObjective } from '@/application/pi-brief/objective-service';
import { getTeamPiBrief } from '@/application/pi-brief/pi-brief-read-service';
import { createTeamRisk } from '@/application/pi-brief/risk-service';
import {
  removeWorkItem,
  restoreWorkItem,
} from '@/application/work-items/work-item-lifecycle-service';
import { seedMockData } from '../../scripts/db/mock-data';
import { features, workItems, boardPlacements } from '@/persistence/schema';
import {
  readTeamPiBoard,
  saveBoardPlacement,
} from '@/application/pi-board/pi-board-service';
import {
  addFeatureEstimateRevision,
  createProject,
  deleteFeature,
  getFeaturePage,
  previewFeatureChangeImpact,
  updateFeatureWithImpact,
} from '@/application/registry/registry-service';
import {
  featureComments,
  featureHistoryEvents,
  members,
} from '@/persistence/schema';

const client = new PGlite();
const db = drizzle(client);
const clock = { today: '2027-01-03' };
let scope: { teamId: string; piId: string };
let saved: typeof features.$inferSelect;
beforeAll(async () => {
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  await seedMockData(db, clock.today);
  saved = (
    await db.select().from(features).where(eq(features.name, 'Saved cards'))
  )[0]!;
  scope = { teamId: saved.owningTeamId, piId: saved.piId };
}, 90000);
afterAll(() => client.close());

const page = () => getFeaturePage(db, saved.id, clock);
it('only uses member avatars for member actors', async () => {
  const member = (await db.select().from(members)).find(
    (m) => m.initials !== 'SM',
  )!;
  await db.insert(featureComments).values(
    ['member:', 'system:'].map((prefix) => ({
      featureId: saved.id,
      body: prefix,
      createdBy: prefix + member.id,
      updatedBy: prefix + member.id,
    })),
  );
  const { comments } = await page();
  expect(comments.find((c) => c.body === 'member:')).toMatchObject({
    authorInitials: member.initials,
    authorAvatarColor: member.avatarColor,
  });
  expect(comments.find((c) => c.body === 'system:')).toMatchObject({
    authorInitials: 'SM',
    authorAvatarColor: '#1A1B22',
  });
});
const preview = (input: unknown) =>
  previewFeatureChangeImpact(db, saved.id, input);
const change = (input: unknown) => updateFeatureWithImpact(db, saved.id, input);
it('merges Feature events, estimates and child states with live progress and comments', async () => {
  await addFeatureEstimateRevision(db, saved.id, { value: 4, unit: 'days' });
  const p = await page();
  expect(p.progress.totalStories).toBe(p.stories.length);
  expect(p.progress.totalSp).toBe(
    p.stories.reduce((sum, r) => sum + (r.sizeSp ?? 0), 0),
  );
  expect(p.status).toBe(
    (await readTeamPiBoard(db, scope, clock)).features.find(
      (f) => f.id === saved.id,
    )!.status,
  );
  expect(p.comments.length).toBeGreaterThan(0);
  expect(p.history.map((e) => e.source)).toEqual(
    expect.arrayContaining([
      'feature',
      'feature_estimate_revision',
      'work_item_state_change',
    ]),
  );
  expect(p.history.some((e) => e.eventType === 'created')).toBe(true);
  const dates = p.history.map((e) => e.recordedAt);
  expect(dates).toEqual([...dates].sort().reverse());
});
it('rejects edits, swapped children and in-place repositioning after preview, then atomically moves all children', async () => {
  const p = await page();
  const projectId = p.pickerOptions.projects.find(
    (row) => row.id !== saved.projectId,
  )!.id;
  const card = (await readTeamPiBoard(db, scope, clock)).workItems.find(
    (c) => c.featureId === saved.id,
  )!;
  const position = {
    ...scope,
    subjectId: card.id,
    view: 'stories',
    subjectType: 'work_item',
    visualLaneKey: card.projectId,
    xPx: card.placement.xPx,
    yPx: 700,
  };
  await saveBoardPlacement(db, position, clock);
  const confirm = async (mutate: () => Promise<unknown>) => {
    const { previewRevision } = await preview({ projectId });
    await mutate();
    const count = await db.$count(featureHistoryEvents);
    await expect(
      change({ projectId, expectedImpactPreviewRevision: previewRevision }),
    ).rejects.toThrow(/preview/);
    expect(await db.$count(featureHistoryEvents)).toBe(count);
    expect((await page()).feature.projectId).toBe(saved.projectId);
  };
  await confirm(() => change({ name: 'Updated cards' }));
  const other = (await db.select().from(workItems)).find(
    (c) =>
      c.teamId === scope.teamId &&
      c.featureId !== saved.id &&
      c.projectId === saved.projectId,
  )!;
  const assign = (id: string, featureId: string | null) =>
    db.update(workItems).set({ featureId }).where(eq(workItems.id, id));
  await confirm(async () => {
    await assign(card.id, null);
    await assign(other.id, saved.id);
  });
  await assign(other.id, other.featureId);
  await assign(card.id, saved.id);
  await confirm(() => saveBoardPlacement(db, { ...position, yPx: 701 }, clock));
  expect(
    (
      await db
        .select()
        .from(boardPlacements)
        .where(eq(boardPlacements.subjectId, card.id))
    )[0]?.yPx,
  ).toBe(701);
  const { previewRevision, projectChange } = await preview({ projectId });
  const children = () =>
    db.select().from(workItems).where(eq(workItems.featureId, saved.id));
  expect(projectChange?.removedAffectedWorkItemCount).toBeGreaterThan(0);
  expect(projectChange?.affectedWorkItemCount).toBe((await children()).length);
  const result = await change({
    projectId,
    expectedImpactPreviewRevision: previewRevision,
  });
  expect(result.impactSummary.resetPlacementCount).toBe(
    projectChange?.boardPlacementResetCount,
  );
  expect((await children()).every((c) => c.projectId === projectId)).toBe(true);
  expect(
    await db.$count(boardPlacements, eq(boardPlacements.subjectId, card.id)),
  ).toBe(0);
});
it('detects PI-only mismatch changes and preserves Story Sprints and placements on PI move', async () => {
  const p = await page();
  const piId = p.pickerOptions.pis.find((row) => row.id !== scope.piId)!.id;
  const c = p.stories.find((row) => !row.sprintId && row.piId === scope.piId)!;
  const card = (await readTeamPiBoard(db, scope, clock)).workItems.find(
    (row) => row.featureId === saved.id,
  )!;
  await saveBoardPlacement(
    db,
    {
      ...scope,
      subjectId: card.id,
      view: 'stories',
      subjectType: 'work_item',
      visualLaneKey: card.projectId,
      xPx: card.placement.xPx,
      yPx: 550,
    },
    clock,
  );
  const stale = await preview({ piId });
  await db.update(workItems).set({ piId }).where(eq(workItems.id, c.id));
  await expect(
    change({ piId, expectedImpactPreviewRevision: stale.previewRevision }),
  ).rejects.toThrow(/preview/);
  const fresh = await preview({ piId });
  expect(fresh.piChange!.mismatchedWorkItemCount).toBe(
    stale.piChange!.mismatchedWorkItemCount - 1,
  );
  const placements = () =>
    db.select().from(boardPlacements).orderBy(boardPlacements.id);
  const before = await placements();
  const result = await change({
    piId,
    expectedImpactPreviewRevision: fresh.previewRevision,
  });
  expect(result.impactSummary.mismatchedPiWorkItemCount).toBe(
    fresh.piChange!.mismatchedWorkItemCount,
  );
  expect(await placements()).toEqual(before);
  expect((await page()).stories.map((s) => s.sprintId)).toEqual(
    p.stories.map((s) => s.sprintId),
  );
});

async function briefFeature() {
  const f = await createBriefFixture(db);
  const feature = await f.feature('Saved cards');
  await createPiObjective(db, {
    ...f.scope,
    text: 'Pay with a saved card',
    commitment: 'committed',
    bvPlanned: 8,
    featureIds: [feature.id],
  });
  const raise = async (title: string, targetType: string, targetId: string) =>
    (
      await createTeamRisk(
        db,
        { ...f.scope, title, links: [{ targetType, targetId }] },
        clock,
      )
    ).risk;
  const direct = await raise('Direct', 'feature', feature.id);
  const brief = async () => {
    const { objectives, risks } = await getTeamPiBrief(db, f.scope, clock);
    return {
      objectiveFeatures: objectives.items.map((o) => o.features.length),
      risks: Object.fromEntries(
        risks.items.map((r) => [r.title, [r.links.length, r.mutationVersion]]),
      ),
    };
  };
  const impact = (query: object) =>
    previewFeatureChangeImpact(db, feature.id, query);
  return { ...f, saved: feature, raise, direct, brief, impact };
}
const titles = (risks: { title: string }[]) => risks.map((r) => r.title).sort();

it('reconciles direct and inherited brief links when the Feature changes PI', async () => {
  const f = await briefFeature();
  const child = await f.work('Inherits', { featureId: f.saved.id });
  const survivor = await f.work('Stays', { sprintId: f.sprints[0].id });
  const remote = await f.work('Remote', {}, f.otherTeam.id);
  const edge = async (from: { id: string }, to: { id: string }) =>
    (
      await createInternalDependency(db, {
        fromWorkItemId: from.id,
        toWorkItemId: to.id,
      })
    ).dependency.id;
  const external = async (title: string, items: { id: string }[]) =>
    (
      await createExternalDependency(
        db,
        {
          trainId: f.train.id,
          piId: f.pi.id,
          title,
          provider: 'Acquirer',
          workItemIds: items.map(({ id }) => id),
        },
        clock,
      )
    ).externalDependency.id;
  await f.raise('Child', 'work_item', child.id);
  await f.raise('Edge', 'internal_dependency', await edge(remote, child));
  await f.raise(
    'Kept edge',
    'internal_dependency',
    await edge(survivor, child),
  );
  await f.raise('Ext', 'external_dependency', await external('A', [child]));
  await f.raise(
    'Kept ext',
    'external_dependency',
    await external('B', [child, survivor]),
  );
  await removeWorkItem(db, child.id, { reason: 'Not needed anymore' });
  await restoreWorkItem(db, child.id);

  const p = await getFeaturePage(db, f.saved.id, clock);
  expect(p.linkedObjectives).toMatchObject([
    { text: 'Pay with a saved card', commitment: 'committed', bvPlanned: 8 },
  ]);
  expect(titles(p.linkedRisks)).toEqual(['Direct']);

  const query = { targetPiId: f.nextPi.id };
  const stale = await f.impact(query);
  expect(stale.affectedObjectives).toHaveLength(1);
  const affected = ['Child', 'Direct', 'Edge', 'Ext'];
  expect(titles(stale.affectedRisks)).toEqual(affected);
  expect(await f.impact({ piId: f.nextPi.id })).toEqual(stale);
  await f.raise('Late', 'feature', f.saved.id);
  const move = (expectedImpactPreviewRevision: string) =>
    updateFeatureWithImpact(db, f.saved.id, {
      piId: f.nextPi.id,
      expectedImpactPreviewRevision,
    });
  await expect(move(stale.previewRevision)).rejects.toThrow(/preview/);
  const before = await f.brief();
  expect(Object.values(before.risks)).toEqual(
    Array.from({ length: 7 }, () => [1, 1]),
  );
  await move((await f.impact(query)).previewRevision);
  const after = await f.brief();
  expect(after.objectiveFeatures).toEqual([0]);
  for (const title of [...affected, 'Late']) {
    expect(after.risks[title]![0], title).toBe(0);
    expect(after.risks[title]![1], title).toBeGreaterThan(1);
  }
  for (const title of ['Kept edge', 'Kept ext'])
    expect(after.risks[title], title).toEqual([1, 1]);
});

it('keeps brief links on a Project-only change and drops them on a Team change', async () => {
  const f = await briefFeature();
  const { id: targetProjectId } = await createProject(db, {
    trainId: f.train.id,
    name: 'Refunds',
    color: '#CC5A7A',
  });
  expect(await f.impact({ targetProjectId })).toMatchObject({
    affectedObjectives: [],
    affectedRisks: [],
  });
  const before = await f.brief();
  await updateFeatureWithImpact(db, f.saved.id, { projectId: targetProjectId });
  expect(await f.brief()).toEqual(before);

  const { previewRevision, affectedRisks } = await f.impact({
    targetTeamId: f.otherTeam.id,
  });
  expect(titles(affectedRisks)).toEqual(['Direct']);
  const move = (expectedImpactPreviewRevision: string) =>
    updateFeatureWithImpact(db, f.saved.id, {
      owningTeamId: f.otherTeam.id,
      expectedImpactPreviewRevision,
    });
  await expect(move('a'.repeat(64))).rejects.toThrow(/preview/);
  await move(previewRevision);
  expect(await f.brief()).toEqual({
    objectiveFeatures: [0],
    risks: { Direct: [0, 2] },
  });
});

it('deletes a Feature with brief links only against a current preview', async () => {
  const f = await briefFeature();
  await expect(deleteFeature(db, f.saved.id)).rejects.toMatchObject({
    status: 409,
  });
  const { previewRevision } = await f.impact({ action: 'delete' });
  await f.raise('Later', 'feature', f.saved.id);
  const remove = (expectedImpactPreviewRevision: string) =>
    deleteFeature(db, f.saved.id, { expectedImpactPreviewRevision });
  await expect(remove(previewRevision)).rejects.toMatchObject({ status: 409 });
  await remove((await f.impact({ action: 'delete' })).previewRevision);
  expect(await f.brief()).toEqual({
    objectiveFeatures: [0],
    risks: { Direct: [0, 2], Later: [0, 2] },
  });
  const plain = await f.feature('No links');
  expect(await deleteFeature(db, plain.id)).toEqual({ deletedId: plain.id });
});

it('detects a Team change that leaves the Feature timestamp unchanged', async () => {
  const f = await createBriefFixture(db);
  const { id } = await f.feature('No links');
  const [row] = await db.select().from(features).where(eq(features.id, id));
  const { previewRevision } = await previewFeatureChangeImpact(db, id, {
    action: 'delete',
  });
  await db
    .update(features)
    .set({ owningTeamId: f.otherTeam.id, updatedAt: row!.updatedAt })
    .where(eq(features.id, id));
  await expect(
    deleteFeature(db, id, { expectedImpactPreviewRevision: previewRevision }),
  ).rejects.toMatchObject({ status: 409 });
});
