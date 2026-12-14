import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  APPROVED_STORY_POINTS,
  AttachTagSchema,
  BUG_REMOVED_REASONS,
  CANONICAL_WORKFLOW_DEFINITIONS,
  CANONICAL_WORKFLOW_STATES,
  ChangeTypeSchema,
  ChecklistTemplateCreateSchema,
  ChecklistTemplateReorderSchema,
  CloseWorkItemSchema,
  CreateCommentSchema,
  CreateWorkItemSchema,
  DuplicateWorkItemSchema,
  ListWorkItemsQuerySchema,
  MoveTeamSchema,
  RemoveWorkItemSchema,
  ReorderIdsSchema,
  RestoreWorkItemSchema,
  STORY_REMOVED_REASONS,
  TagCreateSchema,
  UpdateChecklistItemSchema,
  UpdateWorkItemSchema,
  buildChangeTypePreview,
  buildDroppedFieldsSnapshot,
  computeChecklistProgress,
  cycleChecklistStatus,
  deriveWorkItemLayout,
  deriveWorkItemTypeFromCategory,
  findIncompleteCloseItems,
  getBugRootCauseTypeLabel,
  getCloseActionLabel,
  getVisibleChecklistKinds,
  isRemovedReasonForType,
  normalizeTagName,
  resolveRecategorizedState,
  resolveReopenState,
} from '@/domain/work-items';

const workItemId = '9e0cecb3-7986-4f5d-b30e-7d4f2825f7c1';
const projectId = '9e0cecb3-7986-4f5d-b30e-7d4f2825f7c2';
const teamId = '9e0cecb3-7986-4f5d-b30e-7d4f2825f7c3';
const categoryId = '9e0cecb3-7986-4f5d-b30e-7d4f2825f7c4';
const otherCategoryId = '9e0cecb3-7986-4f5d-b30e-7d4f2825f7c5';
const createInput = { title: ' New work item ', projectId, teamId, categoryId };

const states = Object.fromEntries(
  CANONICAL_WORKFLOW_STATES.map((state) => [state.slug, state]),
) as Record<
  (typeof CANONICAL_WORKFLOW_STATES)[number]['slug'],
  (typeof CANONICAL_WORKFLOW_STATES)[number]
>;
const [delivery, bugWorkflow] = CANONICAL_WORKFLOW_DEFINITIONS;
const deliveryStates = delivery.stateSlugs.map((slug) => states[slug]);
const bugStates = bugWorkflow.stateSlugs.map((slug) => states[slug]);

describe('work-item layouts', () => {
  it.each([
    ['feature', 'story', 'full_story', 'Feature', 'Close story'],
    ['standard', 'story', 'light_story', 'Tech debt', 'Close tech debt'],
    ['maintenance_bugs', 'bug', 'bug', 'Bugs', 'Close bug'],
  ] as const)(
    'derives the type and layout for %s',
    (semanticRole, itemType, layout, label, closeLabel) => {
      expect(
        deriveWorkItemTypeFromCategory({ kind: 'development', semanticRole }),
      ).toBe(itemType);
      expect(deriveWorkItemLayout(itemType, semanticRole)).toBe(layout);
      expect(getCloseActionLabel(layout, label)).toBe(closeLabel);
    },
  );

  it('rejects overhead, missing development roles, and incompatible type/category pairs', () => {
    expect(() =>
      deriveWorkItemTypeFromCategory({ kind: 'overhead', semanticRole: null }),
    ).toThrow(RangeError);
    expect(() =>
      deriveWorkItemTypeFromCategory({
        kind: 'development',
        semanticRole: null,
      }),
    ).toThrow(RangeError);
    expect(() => deriveWorkItemLayout('story', 'maintenance_bugs')).toThrow(
      RangeError,
    );
    expect(() => deriveWorkItemLayout('bug', 'standard')).toThrow(RangeError);
    expect(() => deriveWorkItemLayout('story', null)).toThrow(RangeError);
  });
});

describe('workflow rules', () => {
  it('defines the ten v4.0 states with unique UUIDv4 IDs and established orders and targets', () => {
    expect(new Set(CANONICAL_WORKFLOW_STATES.map(({ id }) => id)).size).toBe(
      10,
    );
    expect(
      CANONICAL_WORKFLOW_STATES.every(
        ({ id }) => z.uuidv4().safeParse(id).success,
      ),
    ).toBe(true);
    expect(deliveryStates.map(({ name }) => name)).toEqual([
      'New',
      'Parked',
      'Active',
      'Quality Check',
      'Acceptance',
      'Closed',
    ]);
    expect(bugStates.map(({ name }) => name)).toEqual([
      'Triage',
      'Parked',
      'Investigating',
      'Correcting',
      'Verification',
      'Closed',
    ]);
    expect(delivery.targetStateSlug).toBe('acceptance');
    expect(bugWorkflow.targetStateSlug).toBe('verification');
    expect(states.parked).toMatchObject({
      stateType: 'waiting',
      color: '#C3B1E6',
    });
    expect(states.verification).toMatchObject({
      stateType: 'done',
      color: '#2E8B57',
    });
  });

  it('maps to the same state, first state of the same type, or first state in order', () => {
    expect(resolveRecategorizedState(states.parked, bugStates)).toBe(
      states.parked,
    );
    expect(resolveRecategorizedState(states.active, bugStates)).toBe(
      states.investigating,
    );
    expect(
      resolveRecategorizedState(states.verification, [
        states.new,
        states.active,
      ]),
    ).toBe(states.new);
    expect(() => resolveRecategorizedState(states.active, [])).toThrow(
      RangeError,
    );
  });

  it('resolves the Story and Bug reopen states and rejects workflows missing them', () => {
    expect(resolveReopenState('story', deliveryStates)).toBe(states.acceptance);
    expect(resolveReopenState('bug', bugStates)).toBe(states.verification);
    expect(() => resolveReopenState('bug', deliveryStates)).toThrow(RangeError);
  });

  it('separates type-specific Removed reasons and accepts the shared reason for either type', () => {
    expect(STORY_REMOVED_REASONS).toHaveLength(4);
    expect(BUG_REMOVED_REASONS).toHaveLength(5);
    for (const reason of STORY_REMOVED_REASONS) {
      expect(isRemovedReasonForType('story', reason)).toBe(true);
      expect(RemoveWorkItemSchema.safeParse({ reason }).success).toBe(true);
    }
    for (const reason of BUG_REMOVED_REASONS) {
      expect(isRemovedReasonForType('bug', reason)).toBe(true);
      expect(RemoveWorkItemSchema.safeParse({ reason }).success).toBe(true);
    }
    expect(isRemovedReasonForType('story', 'Not reproducible')).toBe(false);
    expect(isRemovedReasonForType('bug', 'Moved out of scope by the PO')).toBe(
      false,
    );
    expect(RemoveWorkItemSchema.safeParse({ reason: ' ' }).success).toBe(false);
  });
});

describe('checklist and Tag rules', () => {
  const entries = [
    { checklistKind: 'ac', status: 'not_done' },
    { checklistKind: 'dor', status: 'not_done' },
    { checklistKind: 'dod', status: 'na' },
    { checklistKind: 'dod', status: 'done' },
    { checklistKind: 'dod', status: 'not_done' },
  ] as const;

  it('cycles statuses and counts only applicable entries', () => {
    expect(cycleChecklistStatus('not_done')).toBe('done');
    expect(cycleChecklistStatus('done')).toBe('na');
    expect(cycleChecklistStatus('na')).toBe('not_done');
    const light = entries.filter(({ checklistKind }) =>
      getVisibleChecklistKinds('light_story').includes(checklistKind),
    );
    expect(computeChecklistProgress(light)).toEqual({
      completed: 1,
      applicable: 3,
    });
    expect(computeChecklistProgress([{ status: 'na' }])).toEqual({
      completed: 0,
      applicable: 0,
    });
  });

  it('uses layout-specific checklist tabs and limits Close warnings to unfinished AC and DoD', () => {
    expect(getVisibleChecklistKinds('full_story')).toEqual([
      'ac',
      'dor',
      'dod',
    ]);
    expect(getVisibleChecklistKinds('light_story')).toEqual(['ac', 'dod']);
    expect(getVisibleChecklistKinds('bug')).toEqual(['dor', 'dod']);
    expect(findIncompleteCloseItems('full_story', entries)).toEqual([
      entries[0],
      entries[4],
    ]);
    expect(findIncompleteCloseItems('light_story', entries)).toEqual([
      entries[0],
      entries[4],
    ]);
    expect(findIncompleteCloseItems('bug', entries)).toEqual([entries[4]]);
  });

  it('normalizes Tag names and rejects punctuation, empty values, and oversized slugs', () => {
    expect(normalizeTagName('  API   Migration ')).toBe('api-migration');
    expect(normalizeTagName('__API--- Migration_42- ')).toBe(
      'api-migration-42',
    );
    expect(normalizeTagName('a'.repeat(48))).toBe('a'.repeat(48));
    for (const value of [
      'High Priority!!',
      '   ',
      '___',
      'bug.fix',
      'a'.repeat(49),
    ]) {
      expect(normalizeTagName(value)).toBeNull();
      expect(TagCreateSchema.safeParse({ name: value }).success).toBe(false);
    }
  });
});

describe('strict work-item requests', () => {
  it.each(APPROVED_STORY_POINTS)('accepts %i SP without coercion', (sizeSp) => {
    expect(
      CreateWorkItemSchema.parse({ ...createInput, sizeSp }),
    ).toMatchObject({ sizeSp, title: 'New work item' });
    expect(UpdateWorkItemSchema.parse({ sizeSp })).toEqual({ sizeSp });
  });

  it.each([-1, 4, 7, 21, 1.5, '5'])(
    'rejects invalid SP %s on both write paths',
    (sizeSp) => {
      expect(
        CreateWorkItemSchema.safeParse({ ...createInput, sizeSp }).success,
      ).toBe(false);
      expect(UpdateWorkItemSchema.safeParse({ sizeSp }).success).toBe(false);
    },
  );

  it('accepts nullable fields and real calendar dates and enforces the F007 commitment values', () => {
    expect(
      UpdateWorkItemSchema.parse({ targetDate: '2028-02-29', sizeSp: null }),
    ).toEqual({ targetDate: '2028-02-29', sizeSp: null });
    expect(
      UpdateWorkItemSchema.safeParse({ targetDate: '2027-02-30' }).success,
    ).toBe(false);
    expect(
      CreateWorkItemSchema.safeParse({
        ...createInput,
        targetDate: '2027-02-29',
      }).success,
    ).toBe(false);
    expect(
      UpdateWorkItemSchema.parse({ commitmentType: 'stretch' }).commitmentType,
    ).toBe('stretch');
    expect(
      UpdateWorkItemSchema.safeParse({ commitmentType: 'unplanned' }).success,
    ).toBe(false);
    expect(
      CreateWorkItemSchema.safeParse({ ...createInput, sprintId: teamId })
        .success,
    ).toBe(false);
    expect(
      CreateWorkItemSchema.safeParse({
        ...createInput,
        sprintId: teamId,
        ownerId: workItemId,
      }).success,
    ).toBe(true);
    expect(UpdateWorkItemSchema.parse({ sprintId: null })).toEqual({
      sprintId: null,
    });
  });

  it('validates Bug fields and permits independent Root Cause edits', () => {
    const bug = {
      severity: 's2',
      environment: 'qa',
      rootCauseType: 'third_party',
      reproSteps: ['Load the page'],
    };
    expect(CreateWorkItemSchema.parse({ ...createInput, bug }).bug).toEqual(
      bug,
    );
    expect(
      UpdateWorkItemSchema.parse({ bug: { rootCauseType: null } }),
    ).toEqual({ bug: { rootCauseType: null } });
    expect(
      UpdateWorkItemSchema.parse({ bug: { rootCause: 'Explanation' } }),
    ).toEqual({ bug: { rootCause: 'Explanation' } });
    for (const patch of [
      { severity: 's5' },
      { environment: 'uat' },
      { rootCauseType: 'other' },
      { reproSteps: ['Step'] },
    ]) {
      expect(UpdateWorkItemSchema.safeParse({ bug: patch }).success).toBe(
        false,
      );
    }
    expect(getBugRootCauseTypeLabel('third_party')).toBe('Third-party');
    expect(getBugRootCauseTypeLabel(null)).toBe('Not identified yet');
  });

  it('rejects unknown fields and applies strict query parsing', () => {
    expect(
      CreateWorkItemSchema.safeParse({ ...createInput, actor: 'operator' })
        .success,
    ).toBe(false);
    expect(UpdateWorkItemSchema.safeParse({ teamId }).success).toBe(false);
    expect(
      UpdateWorkItemSchema.safeParse({ userStory: { unknown: 'text' } })
        .success,
    ).toBe(false);
    expect(UpdateWorkItemSchema.safeParse({}).success).toBe(false);
    expect(
      ListWorkItemsQuerySchema.parse({ q: ' WI-5 ', includeRemoved: 'true' }),
    ).toEqual({ q: 'WI-5', includeRemoved: true });
    expect(ListWorkItemsQuerySchema.parse({})).toEqual({
      includeRemoved: false,
    });
    expect(
      ListWorkItemsQuerySchema.safeParse({ includeRemoved: '1' }).success,
    ).toBe(false);
    expect(
      ListWorkItemsQuerySchema.safeParse({ trainId: 'unknown' }).success,
    ).toBe(false);
  });

  it('validates lifecycle actions and structural child and Settings requests', () => {
    expect(CloseWorkItemSchema.parse({})).toEqual({ force: false });
    expect(RestoreWorkItemSchema.safeParse({ stateId: 'closed' }).success).toBe(
      false,
    );
    expect(
      ChangeTypeSchema.safeParse({
        targetCategoryId: categoryId,
        preview: true,
      }).success,
    ).toBe(true);
    expect(
      ChangeTypeSchema.safeParse({ targetCategoryId: categoryId }).success,
    ).toBe(false);
    expect(
      ChangeTypeSchema.safeParse({
        targetCategoryId: categoryId,
        confirmationToken: 'previous token',
      }).success,
    ).toBe(true);
    const move = { targetTrainId: projectId, targetTeamId: teamId };
    expect(MoveTeamSchema.safeParse(move).success).toBe(false);
    expect(
      MoveTeamSchema.safeParse({ ...move, expectedMutationVersion: -1 })
        .success,
    ).toBe(false);
    expect(
      MoveTeamSchema.safeParse({ ...move, expectedMutationVersion: 0 }).success,
    ).toBe(true);
    expect(
      DuplicateWorkItemSchema.safeParse({ title: 'Copy', copyTags: 'true' })
        .success,
    ).toBe(false);
    expect(CreateCommentSchema.safeParse({ body: '  ' }).success).toBe(false);
    expect(UpdateChecklistItemSchema.safeParse({ sortOrder: -1 }).success).toBe(
      false,
    );
    expect(
      ReorderIdsSchema.safeParse({ orderedIds: [workItemId, workItemId] })
        .success,
    ).toBe(false);
    expect(AttachTagSchema.parse({ name: 'API migration' })).toEqual({
      name: 'api-migration',
    });
    expect(
      AttachTagSchema.safeParse({ name: 'tag', tagId: categoryId }).success,
    ).toBe(false);
    const template = { teamId, layoutKind: 'light_story' };
    expect(
      ChecklistTemplateCreateSchema.safeParse({
        ...template,
        checklistKind: 'dor',
        label: 'Ready',
      }).success,
    ).toBe(false);
    expect(
      ChecklistTemplateReorderSchema.safeParse({
        ...template,
        checklistKind: 'dor',
        orderedIds: [],
      }).success,
    ).toBe(false);
    expect(
      ChecklistTemplateCreateSchema.safeParse({
        ...template,
        checklistKind: 'dod',
        label: 'Done',
      }).success,
    ).toBe(true);
  });
});

describe('Change Type', () => {
  const bugCategory = {
    id: categoryId,
    kind: 'development',
    semanticRole: 'maintenance_bugs',
  } as const;
  const storyCategory = {
    id: categoryId,
    kind: 'development',
    semanticRole: 'feature',
  } as const;
  const story = {
    id: workItemId,
    itemType: 'story',
    state: states.active,
    mutationVersion: 0,
    userStory: { asA: 'Operator', iWant: 'Manage a Story', soThat: ' ' },
  } as const;
  const checklist = [
    {
      checklistKind: 'ac',
      label: 'Can edit a field',
      source: 'custom',
      status: 'done',
      sortOrder: 0,
    },
    {
      checklistKind: 'dor',
      label: 'Hidden custom readiness',
      source: 'custom',
      status: 'not_done',
      sortOrder: 0,
    },
    {
      checklistKind: 'dod',
      label: 'Untouched template',
      source: 'template',
      status: 'not_done',
      sortOrder: 0,
    },
    {
      checklistKind: 'dod',
      label: 'Edited status',
      source: 'template',
      status: 'na',
      sortOrder: 1,
    },
  ] as const;

  it('previews Full Story content without modifying the source', () => {
    const preview = buildChangeTypePreview(
      story,
      [],
      checklist,
      bugCategory,
      bugStates,
    );
    expect(preview).toMatchObject({
      targetCategoryId: bugCategory.id,
      targetItemType: 'bug',
      targetLayout: 'bug',
      stateMapping: { fromState: states.active, toState: states.investigating },
      droppedFields: [
        {
          field: 'userStory',
          content: { asA: 'Operator', iWant: 'Manage a Story' },
        },
        { field: 'acceptanceCriteria', count: 1, content: [checklist[0]] },
        { field: 'readinessChecklist', count: 1, content: [checklist[1]] },
        { field: 'doneChecklist', count: 1, content: [checklist[3]] },
      ],
    });
    expect(preview.keptFields).toContain('Description');
    expect(preview.confirmationToken).toMatch(/^[\da-f]{64}$/);
    expect(story.userStory.soThat).toBe(' ');
    expect(checklist).toHaveLength(4);
  });

  it('keeps hidden Light Story content in the snapshot and never restores prior history', () => {
    // A Light Story has the same stored Story fields, even when its layout hides them.
    const lightStory = { ...story, layout: 'light_story' };
    const snapshot = buildDroppedFieldsSnapshot(lightStory, [], checklist);
    expect(snapshot.userStory?.asA).toBe('Operator');
    expect(snapshot.readinessChecklist).toEqual([checklist[1]]);
    expect(snapshot.doneChecklist).toEqual([checklist[3]]);
    expect(snapshot.readinessChecklist?.[0]).not.toBe(checklist[1]);
    expect(Object.isFrozen(snapshot.readinessChecklist?.[0])).toBe(true);
    const convertedBug = {
      ...lightStory,
      state: states.triage,
      itemType: 'bug',
      bug: { severity: 's3' },
    } as const;
    expect(
      buildDroppedFieldsSnapshot(convertedBug, [], []).userStory,
    ).toBeUndefined();
  });

  it('previews Bug to Full Story with ordered repro steps and a destination-bound token', () => {
    const bug = {
      ...story,
      itemType: 'bug',
      state: states.verification,
      bug: { rootCauseType: 'code', severity: 's1' },
    } as const;
    const first = { stepText: 'Start', sortOrder: 0 };
    const second = { stepText: 'Observe', sortOrder: 1 };
    const preview = buildChangeTypePreview(
      bug,
      [second, first],
      [],
      storyCategory,
      deliveryStates,
    );
    expect(preview.targetLayout).toBe('full_story');
    expect(preview.stateMapping.toState).toBe(states.closed);
    expect(preview.droppedFields).toMatchObject([
      { field: 'bug', content: { rootCauseType: 'code', severity: 's1' } },
      { field: 'reproSteps', count: 2, content: [first, second] },
    ]);
    const token = preview.confirmationToken;
    const tokenFor = (
      item: Parameters<typeof buildChangeTypePreview>[0] = bug,
      target: Parameters<typeof buildChangeTypePreview>[3] = storyCategory,
      steps = [first, second],
      targetStates = deliveryStates,
    ) =>
      buildChangeTypePreview(item, steps, [], target, targetStates)
        .confirmationToken;
    expect(tokenFor()).toBe(token);
    expect(tokenFor(bug, { ...storyCategory, id: otherCategoryId })).not.toBe(
      token,
    );
    expect(
      tokenFor(bug, { ...storyCategory, semanticRole: 'standard' }),
    ).not.toBe(token);
    expect(tokenFor({ ...bug, mutationVersion: 1 })).not.toBe(token);
    expect(
      tokenFor(bug, storyCategory, [{ ...first, stepText: 'Changed' }, second]),
    ).not.toBe(token);
    expect(tokenFor(bug, storyCategory, undefined, [states.new])).not.toBe(
      token,
    );
    expect(() =>
      buildChangeTypePreview(
        { ...bug, state: null },
        [],
        [],
        storyCategory,
        deliveryStates,
      ),
    ).toThrow(RangeError);
    expect(() =>
      buildChangeTypePreview(story, [], [], storyCategory, deliveryStates),
    ).toThrow(RangeError);
  });
});
