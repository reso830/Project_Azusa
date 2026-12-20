import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { seedMockData } from '../../scripts/db/mock-data';
import { features, workItems, boardPlacements } from '@/persistence/schema';
import {
  readTeamPiBoard,
  saveBoardPlacement,
} from '@/application/pi-board/pi-board-service';
import {
  addFeatureEstimateRevision,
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
