import { asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  deleteCategory,
  updateCategory,
} from '@/application/categories/category-service';
import { deleteMilestone } from '@/application/calendar/calendar-service';
import {
  deleteIteration,
  deletePi,
} from '@/application/organization/cadence-service';
import {
  createTrain,
  deleteMember,
  deleteTeam,
  deleteTrain,
  updateMember,
} from '@/application/organization/organization-service';
import {
  deleteFeature,
  deleteProject,
  moveProjectFeatures,
  updateFeature,
} from '@/application/registry/registry-service';
import {
  createTemplateItem,
  deleteTemplateItem,
  getTeamTemplates,
  reorderTemplateItems,
  updateTemplateItem,
} from '@/application/work-items/checklist-template-service';
import {
  createTag,
  deleteTag,
  listTags,
  mergeTag,
  renameTag,
} from '@/application/work-items/tag-service';
import {
  changeWorkItemType,
  closeWorkItem,
  deleteWorkItem,
  duplicateWorkItem,
  moveWorkItemTeam,
  removeWorkItem,
  reopenWorkItem,
  restoreWorkItem,
  undoDuplicateWorkItem,
} from '@/application/work-items/work-item-lifecycle-service';
import {
  addChecklistItem,
  addComment,
  addReproStep,
  attachTag,
  createWorkItem,
  deleteChecklistItem,
  deleteReproStep,
  detachTag,
  getWorkItemDetail,
  listWorkItems,
  reorderReproSteps,
  updateChecklistItem,
  updateReproStep,
  updateWorkItem,
} from '@/application/work-items/work-item-service';
import {
  appMetadata,
  categories,
  memberTeamAssignments,
  members,
  pis,
  workItems,
  workItemStateChanges,
  workItemTeamChanges,
} from '@/persistence/schema';
import {
  workItemFixture,
  workItemToday as today,
} from '../support/work-item-fixture';

let f: Awaited<ReturnType<typeof workItemFixture>>;
beforeEach(async () => {
  f = await workItemFixture();
}, 30000);
afterEach(async () => {
  await f?.client.close();
});
const create = (overrides = {}) =>
  createWorkItem(f.db, { ...f.storyInput, ...overrides }, today);
const read = (id: string) => getWorkItemDetail(f.db, id, today);
const patch = (id: string, input: unknown) =>
  updateWorkItem(f.db, id, input, today);
const rejected = (status: number) => expect.objectContaining({ status });
const template = (
  layoutKind: string,
  checklistKind = 'dod',
  label = 'Verify behavior',
) =>
  createTemplateItem(f.db, {
    teamId: f.team,
    layoutKind,
    checklistKind,
    label,
  });

it('appends new, duplicated, restored, and transferred items to their Team ranks', async () => {
  const original = await create();
  const sibling = await create({ categoryId: f.bug });
  const copy = await duplicateWorkItem(
    f.db,
    original.id,
    { title: 'Duplicate' },
    today,
  );
  const rank = async (id: string) =>
    (
      await f.db
        .select({ rank: workItems.backlogRank })
        .from(workItems)
        .where(eq(workItems.id, id))
    )[0]?.rank;
  expect(await rank(original.id)).toBe(1024);
  expect(await rank(sibling.id)).toBe(2048);
  expect(await rank(copy.id)).toBe(3072);

  await removeWorkItem(
    f.db,
    original.id,
    { reason: 'Not needed anymore' },
    today,
  );
  const restored = await restoreWorkItem(f.db, original.id, {}, today);
  expect(await rank(original.id)).toBe(4096);
  const destinationItem = await create({ teamId: f.nextTeam });
  await moveWorkItemTeam(
    f.db,
    original.id,
    {
      targetTrainId: f.art,
      targetTeamId: f.nextTeam,
      expectedMutationVersion: restored.mutationVersion,
    },
    today,
  );
  expect(await rank(destinationItem.id)).toBe(1024);
  expect(await rank(original.id)).toBe(2048);
  expect(await rank(sibling.id)).toBe(2048);
  expect(await rank(copy.id)).toBe(3072);
});

it('rebalances before an append can overflow INT4 and preserves unrelated audit fields', async () => {
  const first = await create();
  const second = await create();
  const otherTeam = await create({ teamId: f.nextTeam });
  await f.db
    .update(workItems)
    .set({ backlogRank: 2_147_483_647 })
    .where(eq(workItems.id, second.id));
  const snapshot = () =>
    f.db
      .select({
        id: workItems.id,
        backlogRank: workItems.backlogRank,
        mutationVersion: workItems.mutationVersion,
        updatedAt: workItems.updatedAt,
        updatedBy: workItems.updatedBy,
      })
      .from(workItems)
      .orderBy(asc(workItems.id));
  const before = await snapshot();
  const appended = await create();
  const after = await snapshot();
  const expectedRanks = new Map([
    [first.id, 1024],
    [second.id, 2048],
    [otherTeam.id, 1024],
  ]);
  expect(after.find(({ id }) => id === appended.id)?.backlogRank).toBe(3072);
  expect(after.filter(({ id }) => id !== appended.id)).toEqual(
    before.map((row) => ({ ...row, backlogRank: expectedRanks.get(row.id) })),
  );
});

async function preview(id: string, targetCategoryId: string) {
  const result = await changeWorkItemType(
    f.db,
    id,
    { targetCategoryId, preview: true },
    today,
  );
  if (!('confirmationToken' in result))
    throw new Error('Expected a Change Type preview.');
  return result;
}

it('creates three layouts, preserves scheduling warnings, filters literal search, and never reuses keys', async () => {
  const [story, light, bug] = await Promise.all([
    create({
      featureId: f.feature,
      piId: f.nextPi,
      milestoneId: f.milestone,
      targetDate: '2027-01-25',
      sizeSp: 5,
      title: 'Checkout 100%',
    }),
    create({ categoryId: f.light, title: 'Light' }),
    create({
      categoryId: f.bug,
      title: 'Bug',
      bug: { severity: 's2', reproSteps: ['Open checkout'] },
    }),
  ]);
  expect(
    new Set([story.workItemKey, light.workItemKey, bug.workItemKey]),
  ).toEqual(new Set(['WI-1', 'WI-2', 'WI-3']));
  expect(story).toMatchObject({
    layout: 'full_story',
    state: { slug: 'new' },
    mutationVersion: 0,
    sizeSp: 5,
  });
  expect(story.warnings.map(({ code }) => code)).toEqual([
    'featurePiMismatch',
    'targetAfterMilestone',
  ]);
  expect(light).toMatchObject({ layout: 'light_story', userStory: null });
  expect(bug).toMatchObject({
    layout: 'bug',
    state: { slug: 'triage' },
    reproSteps: [{ stepText: 'Open checkout' }],
  });
  expect(
    (await listWorkItems(f.db, { q: '100%', includeRemoved: false })).items.map(
      ({ id }) => id,
    ),
  ).toEqual([story.id]);
  expect(
    (
      await listWorkItems(f.db, {
        trainId: f.art,
        teamId: f.team,
        projectId: f.project,
        featureId: f.feature,
        itemType: 'story',
        stateId: story.state!.id,
        includeRemoved: false,
      })
    ).items,
  ).toHaveLength(1);
  await deleteWorkItem(f.db, light.id);
  expect((await create()).workItemKey).toBe('WI-4');
});

it('enforces merged Project, Feature, owner and PI/Sprint links with an effective-dated owner transfer', async () => {
  for (const invalid of [
    { categoryId: f.overhead },
    { teamId: f.externalTeam },
    { categoryId: f.externalFull },
    { teamId: f.nextTeam, featureId: f.feature },
    { teamId: f.nextTeam, ownerId: f.owner },
    { teamId: f.nextTeam, milestoneId: f.milestone },
    { sizeSp: 4 },
  ])
    await expect(create(invalid)).rejects.toEqual(rejected(400));
  const story = await create({
    featureId: f.feature,
    sprintId: f.sprint,
    ownerId: f.owner,
  });
  expect(story.piId).toBe(f.pi);
  for (const input of [
    { projectId: f.nextProject },
    { piId: f.nextPi },
    { teamId: f.nextTeam },
    { categoryId: f.bug },
  ])
    await expect(patch(story.id, input)).rejects.toEqual(rejected(400));
  await updateMember(
    f.db,
    f.owner,
    { teamId: f.nextTeam, effectiveDate: '2027-01-21' },
    today,
  );
  await expect(
    updateWorkItem(
      f.db,
      story.id,
      { title: 'After transfer' },
      { today: '2027-01-22' },
    ),
  ).resolves.toMatchObject({
    ownerId: f.owner,
    sprintId: f.sprint,
    ownerName: 'Avery Chen (Transferred)',
  });
  await expect(
    createWorkItem(
      f.db,
      { ...f.storyInput, ownerId: f.owner, sprintId: f.sprint },
      { today: '2027-01-22' },
    ),
  ).rejects.toEqual(rejected(400));
  expect(await patch(story.id, { ownerId: null })).toMatchObject({
    ownerId: null,
    piId: f.pi,
    sprintId: f.sprint,
  });
  expect(await patch(story.id, { sprintId: null })).toMatchObject({
    piId: f.pi,
    sprintId: null,
  });
  expect(
    await patch(story.id, {
      projectId: f.nextProject,
      featureId: null,
      piId: f.nextPi,
    }),
  ).toMatchObject({ projectId: f.nextProject, piId: f.nextPi });
  await f.db
    .update(pis)
    .set({ recordStatus: 'archived' })
    .where(eq(pis.id, f.nextPi));
  expect(
    (await patch(story.id, { title: 'Archived PI' })).pickerOptions.pis,
  ).toContainEqual(expect.objectContaining({ id: f.nextPi, isArchived: true }));
  await expect(patch((await create()).id, { piId: f.nextPi })).rejects.toEqual(
    rejected(409),
  );
});

it('copies and reorders templates without changing existing checklists and preserves hidden Full Story content', async () => {
  const first = await template('full_story', 'dor', 'First');
  const second = await template('full_story', 'dor', 'Second');
  await reorderTemplateItems(f.db, {
    teamId: f.team,
    layoutKind: 'full_story',
    checklistKind: 'dor',
    orderedIds: [second.id, first.id],
  });
  const story = await create({ userStory: { asA: 'Shopper' } });
  const [copied] = story.checklists.dor!.items;
  expect(copied?.label).toBe('Second');
  await updateTemplateItem(f.db, second.id, { label: 'Edited template' });
  await deleteTemplateItem(f.db, first.id);
  expect(
    (await getTeamTemplates(f.db, f.team)).templates.full_story.dor,
  ).toHaveLength(1);
  expect(
    (await read(story.id)).checklists.dor?.items.map(({ label }) => label),
  ).toEqual(['Second', 'First']);
  await expect(deleteChecklistItem(f.db, story.id, copied!.id)).rejects.toEqual(
    rejected(409),
  );
  await expect(
    updateChecklistItem(f.db, story.id, copied!.id, { label: 'Edit' }),
  ).rejects.toEqual(rejected(409));
  for (const status of ['done', 'na', 'not_done', 'na'])
    await updateChecklistItem(f.db, story.id, copied!.id, { status });
  const custom = await addChecklistItem(f.db, story.id, {
    checklistKind: 'dor',
    label: 'Manual',
  });
  const light = await patch(story.id, { categoryId: f.light });
  expect(light.userStory).toBeNull();
  expect(light.checklists.dor).toBeUndefined();
  await expect(
    addChecklistItem(f.db, story.id, { checklistKind: 'dor', label: 'Hidden' }),
  ).rejects.toEqual(rejected(400));
  const full = await patch(story.id, { categoryId: f.full });
  expect(full.userStory?.asA).toBe('Shopper');
  expect(full.checklists.dor).toMatchObject({
    applicable: 2,
    completed: 0,
    items: expect.arrayContaining([expect.objectContaining({ id: custom.id })]),
  });
  expect(
    (
      await patch((await create({ categoryId: f.light })).id, {
        categoryId: f.full,
      })
    ).checklists.dor?.items,
  ).toMatchObject([{ label: 'Edited template', status: 'not_done' }]);
  await expect(template('light_story', 'dor')).rejects.toEqual(rejected(400));
});

it('enforces Close, Reopen and Removed action boundaries and locks edits while Closed', async () => {
  const story = await create({ acceptanceCriteria: ['Incomplete'] });
  const workflow = story.workflow.states;
  const state = (slug: string) =>
    workflow.find((state) => state.slug === slug)!.id;
  await expect(patch(story.id, { stateId: state('closed') })).rejects.toEqual(
    rejected(400),
  );
  expect(await closeWorkItem(f.db, story.id)).toMatchObject({
    requiresConfirmation: true,
    incompleteItems: [{ label: 'Incomplete' }],
  });
  expect((await read(story.id)).mutationVersion).toBe(0);
  expect(await closeWorkItem(f.db, story.id, { force: true })).toMatchObject({
    workItem: { state: { slug: 'closed' } },
  });
  await expect(closeWorkItem(f.db, story.id)).rejects.toEqual(rejected(409));
  await expect(patch(story.id, { stateId: state('active') })).rejects.toEqual(
    rejected(409),
  );
  expect((await reopenWorkItem(f.db, story.id)).state?.slug).toBe('acceptance');
  await expect(
    removeWorkItem(f.db, story.id, { reason: 'Not reproducible' }),
  ).rejects.toEqual(rejected(400));
  await removeWorkItem(f.db, story.id, {
    reason: 'Not needed anymore',
    note: 'Superseded',
  });
  await expect(
    removeWorkItem(f.db, story.id, { reason: 'Not needed anymore' }),
  ).rejects.toEqual(rejected(409));
  await expect(patch(story.id, { stateId: state('active') })).rejects.toEqual(
    rejected(409),
  );
  await expect(
    restoreWorkItem(f.db, story.id, { stateId: state('closed') }),
  ).rejects.toEqual(rejected(400));
  expect(
    (await listWorkItems(f.db, { includeRemoved: false })).items,
  ).toHaveLength(0);
  expect(
    (await listWorkItems(f.db, { includeRemoved: true })).items,
  ).toHaveLength(1);
  expect(await restoreWorkItem(f.db, story.id)).toMatchObject({
    isRemoved: false,
    removedReason: null,
    state: { slug: 'new' },
  });
  expect(
    await f.db.$count(
      workItemStateChanges,
      eq(workItemStateChanges.workItemId, story.id),
    ),
  ).toBe(5);
  const bug = await create({ categoryId: f.bug });
  await closeWorkItem(f.db, bug.id);
  await expect(
    patch(bug.id, { bug: { rootCauseType: 'code' } }),
  ).rejects.toEqual(rejected(409));
  expect((await reopenWorkItem(f.db, bug.id)).state?.slug).toBe('verification');
  expect(
    (await patch(bug.id, { bug: { rootCauseType: 'code' } })).bug
      ?.rootCauseType,
  ).toBe('code');
  await removeWorkItem(f.db, bug.id, { reason: 'Not reproducible' });
  expect(
    (await patch(bug.id, { bug: { rootCause: 'Only one browser' } })).bug
      ?.rootCause,
  ).toBe('Only one browser');
});

it('binds the conversion preview, snapshots dropped fields, replaces templates, and preserves discussions', async () => {
  await template('full_story', 'dor');
  await template('bug', 'dod', 'Retest Bug');
  const story = await create({
    userStory: { asA: 'Shopper' },
    acceptanceCriteria: ['Pay'],
  });
  await addChecklistItem(f.db, story.id, {
    checklistKind: 'dor',
    label: 'Dropped custom readiness',
  });
  await patch(story.id, { categoryId: f.light });
  const first = await preview(story.id, f.bug);
  expect(first.droppedFields).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        field: 'userStory',
        content: { asA: 'Shopper' },
      }),
      expect.objectContaining({
        field: 'readinessChecklist',
        content: [
          expect.objectContaining({ label: 'Dropped custom readiness' }),
        ],
      }),
    ]),
  );
  const edit = addComment(f.db, story.id, { body: 'Keep this discussion' });
  const stale = changeWorkItemType(f.db, story.id, {
    targetCategoryId: f.bug,
    confirmationToken: first.confirmationToken,
  });
  await expect(stale).rejects.toEqual(rejected(409));
  await edit;
  const refreshed = await preview(story.id, f.bug);
  await changeWorkItemType(f.db, story.id, {
    targetCategoryId: f.bug,
    confirmationToken: refreshed.confirmationToken,
  });
  const converted = await read(story.id);
  expect(converted).toMatchObject({
    workItemKey: story.workItemKey,
    layout: 'bug',
    userStory: null,
    comments: [{ body: 'Keep this discussion' }],
    checklists: { dod: { items: [{ label: 'Retest Bug' }] } },
  });
  expect(
    converted.history.find(({ eventType }) => eventType === 'type_changed')
      ?.payloadJson.droppedSnapshot,
  ).toMatchObject({
    userStory: { asA: 'Shopper' },
    acceptanceCriteria: [{ label: 'Pay' }],
  });
  const toFull = await preview(story.id, f.full);
  await expect(
    changeWorkItemType(f.db, story.id, {
      targetCategoryId: f.light,
      confirmationToken: toFull.confirmationToken,
    }),
  ).rejects.toEqual(rejected(409));
  await changeWorkItemType(f.db, story.id, {
    targetCategoryId: f.full,
    confirmationToken: toFull.confirmationToken,
  });
  expect((await read(story.id)).userStory?.asA).toBeNull();
  await removeWorkItem(f.db, story.id, { reason: 'Not needed anymore' });
  await expect(preview(story.id, f.bug)).rejects.toEqual(rejected(409));
});

it('moves within and across ARTs with version protection and immutable transfer history', async () => {
  const item = await create({
    featureId: f.feature,
    ownerId: f.owner,
    sprintId: f.sprint,
    milestoneId: f.milestone,
  });
  await patch(item.id, { milestoneId: null });
  const target = { targetTrainId: f.art, targetTeamId: f.nextTeam };
  await expect(
    moveWorkItemTeam(f.db, item.id, { ...target, expectedMutationVersion: 0 }),
  ).rejects.toEqual(rejected(409));
  const moved = await moveWorkItemTeam(f.db, item.id, {
    ...target,
    expectedMutationVersion: 1,
  });
  expect(moved).toMatchObject({
    projectId: f.project,
    categoryId: f.full,
    workItemKey: item.workItemKey,
    teamId: f.nextTeam,
    featureId: null,
    ownerId: null,
    piId: null,
    sprintId: null,
    milestoneId: null,
  });
  await expect(
    moveWorkItemTeam(f.db, item.id, {
      targetTrainId: f.otherArt,
      targetTeamId: f.externalTeam,
      expectedMutationVersion: 2,
    }),
  ).rejects.toEqual(rejected(409));
  const removed = await removeWorkItem(f.db, item.id, {
    reason: 'Not needed anymore',
  });
  const external = await moveWorkItemTeam(f.db, item.id, {
    targetTrainId: f.otherArt,
    targetTeamId: f.externalTeam,
    targetProjectId: f.externalProject,
    targetCategoryId: f.externalFull,
    expectedMutationVersion: removed.mutationVersion,
  });
  expect(external).toMatchObject({
    isRemoved: true,
    removedReason: 'Not needed anymore',
    state: null,
    trainId: f.otherArt,
  });
  await deleteFeature(f.db, f.feature);
  const history = await f.db
    .select()
    .from(workItemTeamChanges)
    .where(eq(workItemTeamChanges.workItemId, item.id));
  expect(history).toContainEqual(
    expect.objectContaining({
      clearedFeatureKey: 'F-1',
      clearedFeatureName: 'Checkout',
    }),
  );
  await expect(deleteProject(f.db, f.project)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining('Team Change history'),
  });
  await expect(deleteTeam(f.db, f.nextTeam)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining('Team Change history'),
  });
  await expect(deleteTrain(f.db, f.art)).rejects.toMatchObject({
    status: 409,
    message: expect.stringContaining('Team Change history'),
  });
});

it('deduplicates Tags, copies Bug report content, and protects or permits Undo based on direct edits', async () => {
  const source = await createTag(f.db, { name: '  Check_Out  ' });
  const target = await createTag(f.db, { name: 'Payments' });
  await expect(createTag(f.db, { name: 'Check Out' })).rejects.toEqual(
    rejected(409),
  );
  await expect(
    renameTag(f.db, source.id, { name: 'Payments' }),
  ).rejects.toEqual(rejected(409));
  await expect(createTag(f.db, { name: 'invalid!' })).rejects.toEqual(
    rejected(400),
  );
  const bug = await create({
    categoryId: f.bug,
    description: 'Description',
    tagNames: ['Check Out', 'Payments'],
    bug: {
      severity: 's2',
      rootCauseType: 'code',
      rootCause: 'Cache',
      reproSteps: ['First', 'Second'],
    },
  });
  await expect(deleteTag(f.db, source.id)).rejects.toEqual(rejected(409));
  await expect(undoDuplicateWorkItem(f.db, bug.id)).rejects.toEqual(
    rejected(409),
  );
  const copy = await duplicateWorkItem(f.db, bug.id, {
    title: 'Copy',
    copyDescription: true,
    copyTags: true,
    linkRelated: true,
  });
  expect(copy).toMatchObject({
    createdByDuplicate: true,
    mutationVersion: 0,
    piId: null,
    ownerId: null,
    bug: { severity: 's2', rootCause: 'Cache' },
    reproSteps: [{ stepText: 'First' }, { stepText: 'Second' }],
    relatedSourceItem: { id: bug.id },
  });
  const before = await preview(copy.id, f.full);
  expect(
    await mergeTag(f.db, source.id, { targetTagId: target.id }),
  ).toMatchObject({ transferredCount: 0, targetItemCount: 2 });
  expect((await preview(copy.id, f.full)).confirmationToken).toBe(
    before.confirmationToken,
  );
  await deleteWorkItem(f.db, bug.id);
  expect(await read(copy.id)).toMatchObject({
    relatedSourceItem: null,
    mutationVersion: 0,
    tags: [{ name: 'payments' }],
  });
  await expect(
    undoDuplicateWorkItem(f.db, copy.id, { hasCommitmentHistory: () => true }),
  ).rejects.toEqual(rejected(409));
  expect((await undoDuplicateWorkItem(f.db, copy.id)).undone).toBe(true);
  expect(await listTags(f.db)).toEqual([{ ...target, itemCount: 0 }]);

  const story = await create({ acceptanceCriteria: ['Checkout succeeds'] });
  const criterion = story.checklists.ac!.items[0]!;
  await updateChecklistItem(f.db, story.id, criterion.id, { status: 'done' });
  const copy2 = await duplicateWorkItem(f.db, story.id, {
    title: 'Edited copy',
    copyAc: true,
  });
  expect(copy2.checklists.ac?.items).toMatchObject([
    { label: criterion.label, status: 'not_done' },
  ]);
  const attached = await attachTag(f.db, copy2.id, { tagId: target.id });
  expect(attached.attached).toBe(true);
  expect((await attachTag(f.db, copy2.id, { tagId: target.id })).attached).toBe(
    false,
  );
  await detachTag(f.db, copy2.id, target.id);
  await expect(undoDuplicateWorkItem(f.db, copy2.id)).rejects.toEqual(
    rejected(409),
  );
  await updateCategory(f.db, f.full, { recordStatus: 'archived' });
  await expect(
    duplicateWorkItem(f.db, story.id, { title: 'Archived' }),
  ).rejects.toEqual(rejected(409));
});

it('orders Bug repro steps and makes deletion of a copied child invalidate Undo', async () => {
  const bug = await create({ categoryId: f.bug });
  const first = await addReproStep(f.db, bug.id, { stepText: 'First' });
  const second = await addReproStep(f.db, bug.id, { stepText: 'Second' });
  await updateReproStep(f.db, bug.id, second.id, { stepText: 'Updated' });
  await expect(
    reorderReproSteps(f.db, bug.id, { orderedIds: [first.id] }),
  ).rejects.toEqual(rejected(400));
  await reorderReproSteps(f.db, bug.id, { orderedIds: [second.id, first.id] });
  const copy = await duplicateWorkItem(f.db, bug.id, {
    title: 'Copy of report',
    copyDescription: true,
  });
  expect(
    copy.reproSteps.map(({ stepText, sortOrder }) => [stepText, sortOrder]),
  ).toEqual([
    ['Updated', 0],
    ['First', 1],
  ]);
  await deleteReproStep(f.db, copy.id, copy.reproSteps[0]!.id);
  expect((await read(copy.id)).reproSteps[0]?.sortOrder).toBe(0);
  await expect(undoDuplicateWorkItem(f.db, copy.id)).rejects.toEqual(
    rejected(409),
  );
});

it('guards referenced parent deletes and updates, and reconciles both Feature Project write paths', async () => {
  const story = await create({
    featureId: f.feature,
    sprintId: f.sprint,
    ownerId: f.owner,
    milestoneId: f.milestone,
  });
  for (const remove of [
    () => deleteFeature(f.db, f.feature),
    () => deleteProject(f.db, f.project),
    () => deleteTeam(f.db, f.team),
    () => deleteTrain(f.db, f.art),
    () => deletePi(f.db, f.pi),
    () => deleteIteration(f.db, f.sprint),
    () => deleteMember(f.db, f.owner),
    () => deleteMilestone(f.db, f.milestone),
    () => deleteCategory(f.db, f.full),
    () => updateCategory(f.db, f.full, { semanticRole: 'standard' }),
    () => updateFeature(f.db, f.feature, { owningTeamId: f.nextTeam }),
  ])
    await expect(remove()).rejects.toEqual(rejected(409));
  await moveProjectFeatures(f.db, f.project, {
    targetProjectId: f.nextProject,
  });
  expect(await read(story.id)).toMatchObject({
    projectId: f.nextProject,
    mutationVersion: 1,
    history: expect.arrayContaining([
      expect.objectContaining({ eventType: 'planning_changed' }),
    ]),
  });
  await updateFeature(f.db, f.feature, { projectId: f.project });
  expect(await read(story.id)).toMatchObject({
    projectId: f.project,
    mutationVersion: 2,
  });
  const removed = await removeWorkItem(f.db, story.id, {
    reason: 'Not needed anymore',
  });
  expect(removed.canDelete).toBe(true);
  expect(
    (
      await getWorkItemDetail(f.db, story.id, {
        hasCommitmentHistory: () => true,
      })
    ).canDelete,
  ).toBe(false);
  await expect(deleteFeature(f.db, f.feature)).rejects.toEqual(rejected(409));
  await expect(
    deleteWorkItem(f.db, story.id, {}, { hasCommitmentHistory: () => true }),
  ).rejects.toEqual(rejected(409));
});

it('resolves F021 actor identity and renders renamed, archived and former authors', async () => {
  const story = await create();
  expect(story.createdBy).toBe('local:sm');
  await f.db
    .insert(appMetadata)
    .values({ key: 'local_operator_member_id', value: { memberId: f.owner } });
  const comment = await addComment(f.db, story.id, { body: 'A note' });
  expect(comment.createdBy).toBe(`member:${f.owner}`);
  await patch(story.id, { sizeSp: 8 });
  await f.db
    .update(members)
    .set({ fullName: 'Taylor Chen', recordStatus: 'archived' })
    .where(eq(members.id, f.owner));
  const after = await read(story.id);
  expect(after.updatedByDisplayName).toBe('Taylor Chen (Archived)');
  expect(after.comments[0]).toMatchObject({
    authorDisplayName: 'Taylor Chen (Archived)',
    authorInitials: 'AC',
  });
  expect(
    after.history.find(({ eventType }) => eventType === 'size_changed'),
  ).toMatchObject({ actorDisplayName: 'Taylor Chen (Archived)' });
  expect(
    (await addComment(f.db, story.id, { body: 'Fallback' })).createdBy,
  ).toBe('local:sm');
  await f.db
    .delete(memberTeamAssignments)
    .where(eq(memberTeamAssignments.memberId, f.owner));
  await f.db.delete(members).where(eq(members.id, f.owner));
  expect((await read(story.id)).comments).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ authorDisplayName: 'Former member' }),
    ]),
  );
});

it('allows deleting unrelated parents and clear existing association after archived references', async () => {
  const empty = await createTrain(f.db, { name: 'Empty F007' });
  await expect(deleteTrain(f.db, empty.id)).resolves.toMatchObject({
    id: empty.id,
  });
  const story = await create();
  await f.db
    .update(categories)
    .set({ recordStatus: 'archived' })
    .where(eq(categories.id, f.full));
  expect(await patch(story.id, { title: 'Still readable' })).toMatchObject({
    categoryName: 'Feature development (Archived)',
  });
  await expect(create()).rejects.toEqual(rejected(409));
});
