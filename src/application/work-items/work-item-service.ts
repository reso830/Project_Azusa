import { invalidateWorkItemBoardPlacementsInTx } from '../pi-board/placement-store';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  AttachTagSchema,
  CreateChecklistItemSchema,
  CreateCommentSchema,
  CreateReproStepSchema,
  CreateWorkItemSchema,
  deriveWorkItemLayout,
  getVisibleChecklistKinds,
  ReorderIdsSchema,
  resolveRecategorizedState,
  UpdateChecklistItemSchema,
  UpdateReproStepSchema,
  UpdateWorkItemSchema,
} from '@/domain/work-items';
import {
  features,
  iterations,
  members,
  memberTeamAssignments,
  milestones,
  pis,
  projects,
  tags,
  teams,
  trains,
  workItemChecklistItems,
  workItemComments,
  workItemReproSteps,
  workItemTags,
} from '@/persistence/schema';
import { assignmentAt } from '../organization/organization-service';
import {
  ConflictError,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  type OrganizationTransaction,
} from '../organization/errors';
import { findOrCreateTag } from './tag-service';
import { readWorkItemDetail } from './work-item-read-service';
import {
  applySprintChangeInTx,
  validateSprintAssignment,
} from '../backlog/sprint-change';
import {
  allocateNextBottomBacklogRank,
  assertWorkItemEditable,
  bugColumns,
  categoryType,
  copyTeamTemplates,
  getCategory,
  getItemLayout,
  getWorkflow,
  insertWorkItem,
  itemToday,
  lockEditableWorkItem,
  lockItemWithTeamLock,
  recordHistory,
  recordStateChange,
  selectedOrder,
  updateLockedItem,
  userStoryColumns,
  workItemWrite,
  type WorkItem,
  type WorkItemInsert,
  type WorkItemOptions,
} from './work-item-store';

export { getWorkItemDetail, listWorkItems } from './work-item-read-service';

type Links = Pick<
  WorkItem,
  | 'trainId'
  | 'projectId'
  | 'teamId'
  | 'categoryId'
  | 'featureId'
  | 'piId'
  | 'sprintId'
  | 'ownerId'
  | 'milestoneId'
>;

async function checkLinks(
  tx: OrganizationTransaction,
  links: Links,
  previous: WorkItem | null,
  explicitPi: boolean,
  today: string,
  options: WorkItemOptions,
  validatedSprintPi?: string,
) {
  const project = requireRecord(
    await tx.select().from(projects).where(eq(projects.id, links.projectId)),
    'Project',
  );
  const team = requireRecord(
    await tx.select().from(teams).where(eq(teams.id, links.teamId)),
    'Team',
  );
  const category = await getCategory(tx, links.categoryId);
  if (
    [project, team, category].some(({ trainId }) => trainId !== links.trainId)
  )
    throw new ValidationError(
      'Project, Team and Category must belong to the same ART.',
    );
  if (
    !previous ||
    previous.projectId !== links.projectId ||
    previous.categoryId !== links.categoryId ||
    (links.featureId !== null && links.featureId !== previous.featureId)
  ) {
    requireActive(
      requireRecord(
        await tx.select().from(trains).where(eq(trains.id, links.trainId)),
        'ART',
      ),
      'ART',
    );
  }
  if (!previous) requireActive(team, 'Team');
  if (previous?.categoryId !== category.id) requireActive(category, 'Category');
  const itemType = categoryType(category);
  if (previous && itemType !== previous.itemType)
    throw new ValidationError(
      'Use Change type to convert between Story and Bug.',
    );
  const layout = deriveWorkItemLayout(itemType, category.semanticRole);
  if (links.featureId) {
    const feature = requireRecord(
      await tx.select().from(features).where(eq(features.id, links.featureId)),
      'Feature',
    );
    if (feature.projectId !== project.id || feature.owningTeamId !== team.id)
      throw new ValidationError(
        'Feature must belong to this Project and Team.',
      );
  }

  let piId = links.piId;
  if (validatedSprintPi !== undefined) {
    if (explicitPi && piId !== validatedSprintPi)
      throw new ValidationError('PI must match the selected Sprint.');
    piId = validatedSprintPi;
  } else if (links.sprintId && !previous) {
    piId = await validateSprintAssignment(tx, links, links.sprintId, options);
  } else if (links.sprintId) {
    const sprint = requireRecord(
      await tx
        .select()
        .from(iterations)
        .where(eq(iterations.id, links.sprintId)),
      'Sprint',
    );
    if (explicitPi && piId !== sprint.piId)
      throw new ValidationError('PI must match the selected Sprint.');
    if (previous?.sprintId !== sprint.id) requireActive(sprint, 'Sprint');
    piId = sprint.piId;
  }
  if (
    piId &&
    validatedSprintPi === undefined &&
    (previous || links.sprintId === null)
  ) {
    const pi = requireRecord(
      await tx.select().from(pis).where(eq(pis.id, piId)),
      'PI',
    );
    if (pi.trainId !== links.trainId)
      throw new ValidationError('PI must belong to this ART.');
    if (
      previous?.piId !== pi.id ||
      (links.sprintId && previous?.sprintId !== links.sprintId)
    )
      requireActive(pi, 'PI');
  }
  if (links.ownerId && links.ownerId !== previous?.ownerId) {
    const owner = requireRecord(
      await tx.select().from(members).where(eq(members.id, links.ownerId)),
      'Member',
    );
    requireActive(owner, 'Member');
    const assigned = await tx.$count(
      memberTeamAssignments,
      and(
        eq(memberTeamAssignments.memberId, owner.id),
        eq(memberTeamAssignments.teamId, team.id),
        assignmentAt(today),
      ),
    );
    if (!assigned)
      throw new ValidationError(
        'Owner must currently be assigned to this Team.',
      );
  }
  if (links.milestoneId) {
    const milestone = requireRecord(
      await tx
        .select()
        .from(milestones)
        .where(eq(milestones.id, links.milestoneId)),
      'Milestone',
    );
    if (milestone.teamId !== team.id)
      throw new ValidationError('Milestone must belong to this Team.');
  }
  return { piId, itemType, layout, category };
}

function checkLayoutFields(
  layout: ReturnType<typeof deriveWorkItemLayout>,
  userStory: unknown,
  bug: unknown,
  acceptanceCriteria?: readonly string[],
) {
  if (userStory !== undefined && layout !== 'full_story')
    throw new ValidationError(
      'User Story fields are only available on Full Stories.',
    );
  if (bug !== undefined && layout !== 'bug')
    throw new ValidationError('Bug report fields are only available on Bugs.');
  if (layout === 'bug' && acceptanceCriteria?.length)
    throw new ValidationError('Bugs do not have Acceptance Criteria.');
}

export async function createWorkItem(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(CreateWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const project = requireRecord(
      await tx
        .select({ trainId: projects.trainId })
        .from(projects)
        .where(eq(projects.id, data.projectId)),
      'Project',
    );
    const { userStory, bug, acceptanceCriteria, tagNames, ...fields } = data;
    const links = {
      trainId: project.trainId,
      projectId: fields.projectId,
      teamId: fields.teamId,
      categoryId: fields.categoryId,
      featureId: fields.featureId ?? null,
      piId: fields.piId ?? null,
      sprintId: fields.sprintId ?? null,
      ownerId: fields.ownerId ?? null,
      milestoneId: fields.milestoneId ?? null,
    };
    const { category, itemType, layout, piId } = await checkLinks(
      tx,
      links,
      null,
      false,
      itemToday(options),
      options,
    );
    checkLayoutFields(layout, userStory, bug, acceptanceCriteria);
    const workflow = await getWorkflow(tx, category);
    const initial = requireRecord(workflow.states, 'Initial workflow state');
    const item = await insertWorkItem(tx, actor, {
      ...fields,
      ...links,
      piId,
      itemType,
      stateId: initial.id,
      ...userStoryColumns(userStory),
      ...bugColumns(bug),
    });
    await copyTeamTemplates(tx, item, layout, actor);
    if (acceptanceCriteria?.length)
      await tx.insert(workItemChecklistItems).values(
        acceptanceCriteria.map((label, sortOrder) => ({
          workItemId: item.id,
          label,
          sortOrder,
          checklistKind: 'ac' as const,
          source: 'custom' as const,
          createdBy: actor,
          updatedBy: actor,
        })),
      );
    if (bug?.reproSteps?.length)
      await tx.insert(workItemReproSteps).values(
        bug.reproSteps.map((stepText, sortOrder) => ({
          workItemId: item.id,
          stepText,
          sortOrder,
          createdBy: actor,
          updatedBy: actor,
        })),
      );
    for (const name of [...new Set(tagNames)].sort()) {
      const tag = await findOrCreateTag(tx, name, actor);
      await tx
        .insert(workItemTags)
        .values({ workItemId: item.id, tagId: tag.id, createdBy: actor })
        .onConflictDoNothing();
    }
    await recordStateChange(tx, actor, null, item);
    await recordHistory(tx, item.id, actor, 'created', 'Created work item', {
      stateId: item.stateId,
    });
    return readWorkItemDetail(tx, item.id, options);
  });
}

type HistoryGroup = {
  event: Parameters<typeof recordHistory>[3];
  label: string;
  fields: readonly (keyof WorkItem)[];
};
const historyGroups: readonly HistoryGroup[] = [
  { event: 'size_changed', label: 'Size changed', fields: ['sizeSp'] },
  {
    event: 'severity_changed',
    label: 'Severity changed',
    fields: ['bugSeverity'],
  },
  {
    event: 'category_changed',
    label: 'Category changed',
    fields: ['categoryId'],
  },
  {
    event: 'planning_changed',
    label: 'Planning details changed',
    fields: [
      'projectId',
      'featureId',
      'piId',
      'sprintId',
      'ownerId',
      'milestoneId',
      'targetDate',
      'commitmentType',
      'stretchReason',
    ],
  },
  {
    event: 'blocked_changed',
    label: 'Blocked status changed',
    fields: ['isBlocked', 'blockedReason'],
  },
  {
    event: 'root_cause_changed',
    label: 'Root Cause changed',
    fields: ['bugRootCauseType', 'bugRootCause'],
  },
  {
    event: 'bug_report_changed',
    label: 'Bug report changed',
    fields: [
      'bugEnvironment',
      'bugVersion',
      'bugDeviceOs',
      'bugExpectedResult',
      'bugActualResult',
    ],
  },
];

async function recordPatchHistory(
  tx: OrganizationTransaction,
  actor: string,
  before: WorkItem,
  after: WorkItem,
  sprintSummary?: string,
) {
  if (before.stateId !== after.stateId) {
    await recordStateChange(tx, actor, before, after);
    await recordHistory(tx, after.id, actor, 'state_changed', 'State changed', {
      fromStateId: before.stateId,
      toStateId: after.stateId,
    });
  }
  for (const { event, label, fields } of historyGroups) {
    const changed = fields.filter((field) => before[field] !== after[field]);
    if (changed.length)
      await recordHistory(
        tx,
        after.id,
        actor,
        event,
        event === 'planning_changed' && sprintSummary ? sprintSummary : label,
        {
          changes: Object.fromEntries(
            changed.map((field) => [
              field,
              { before: before[field], after: after[field] },
            ]),
          ),
        },
      );
  }
}

function providedLink<T>(value: T | undefined, original: T): T {
  return value === undefined ? original : value;
}

export async function updateWorkItem(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  if (
    input !== null &&
    typeof input === 'object' &&
    Object.hasOwn(input, 'teamId')
  )
    throw new ValidationError('Use Move to another team');
  const data = validate(UpdateWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item =
      data.sprintId !== undefined
        ? await lockItemWithTeamLock(tx, id)
        : await lockEditableWorkItem(tx, id);
    if (data.sprintId !== undefined) await assertWorkItemEditable(tx, item);
    const { stateId, userStory, bug, ...fields } = data;
    const links = {
      trainId: item.trainId,
      teamId: item.teamId,
      projectId: fields.projectId ?? item.projectId,
      categoryId: fields.categoryId ?? item.categoryId,
      featureId: providedLink(fields.featureId, item.featureId),
      piId: providedLink(fields.piId, item.piId),
      sprintId: providedLink(fields.sprintId, item.sprintId),
      ownerId: providedLink(fields.ownerId, item.ownerId),
      milestoneId: providedLink(fields.milestoneId, item.milestoneId),
    };
    const sprintChange = await applySprintChangeInTx(
      tx,
      item,
      links.sprintId,
      actor,
      {
        ...options,
        skipHistoryWrite: true,
        requestedStretch: fields.commitmentType === 'stretch',
      },
    );
    const { category, layout, piId } = await checkLinks(
      tx,
      links,
      item,
      fields.piId !== undefined,
      itemToday(options),
      options,
      sprintChange.changed && links.sprintId !== null
        ? sprintChange.patch.piId!
        : undefined,
    );
    checkLayoutFields(layout, userStory, bug);
    const recategorized = category.id !== item.categoryId;
    const patch: Partial<WorkItemInsert> = {
      ...fields,
      ...sprintChange.patch,
      piId,
      ...(sprintChange.changed
        ? { backlogRank: await allocateNextBottomBacklogRank(tx, item.teamId) }
        : {}),
      ...userStoryColumns(userStory),
      ...bugColumns(bug),
    };
    if (stateId !== undefined || (recategorized && item.stateId)) {
      const workflow = await getWorkflow(tx, category);
      if (item.isRemoved)
        throw new ConflictError('Work item is Removed; use /restore.');
      const oldWorkflow = recategorized
        ? await getWorkflow(tx, await getCategory(tx, item.categoryId))
        : workflow;
      const oldState = requireRecord(
        oldWorkflow.states.filter((state) => state.id === item.stateId),
        'Current workflow state',
      );
      if (stateId !== undefined) {
        const target = workflow.states.find((state) => state.id === stateId);
        if (!target)
          throw new ValidationError(
            'State must belong to the assigned workflow.',
          );
        if (target.slug === 'closed')
          throw new ValidationError('Use /close to close a work item.');
        patch.stateId = stateId;
      } else {
        patch.stateId = resolveRecategorizedState(oldState, workflow.states).id;
      }
    }
    const updated = await updateLockedItem(tx, id, actor, patch);
    if (
      item.sprintId !== updated.sprintId ||
      item.projectId !== updated.projectId ||
      item.commitmentType !== updated.commitmentType
    )
      await invalidateWorkItemBoardPlacementsInTx(tx, [id]);
    await recordPatchHistory(tx, actor, item, updated, sprintChange.summary);
    if (
      recategorized &&
      layout === 'full_story' &&
      !(await tx.$count(
        workItemChecklistItems,
        and(
          eq(workItemChecklistItems.workItemId, id),
          eq(workItemChecklistItems.checklistKind, 'dor'),
        ),
      ))
    ) {
      const copied = await copyTeamTemplates(tx, updated, layout, actor, true);
      if (copied)
        await recordHistory(
          tx,
          id,
          actor,
          'checklist_changed',
          'Copied Full Story readiness template',
          { copied },
        );
    }
    return readWorkItemDetail(tx, id, options);
  });
}

const checklist = workItemChecklistItems;
const repro = workItemReproSteps;

async function requireChecklistKind(
  tx: OrganizationTransaction,
  item: WorkItem,
  kind: typeof checklist.$inferSelect.checklistKind,
) {
  if (!getVisibleChecklistKinds(await getItemLayout(tx, item)).includes(kind))
    throw new ValidationError(
      'This checklist does not apply to the work item layout.',
    );
}

export async function addChecklistItem(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const data = validate(CreateChecklistItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await requireChecklistKind(
      tx,
      await lockEditableWorkItem(tx, id),
      data.checklistKind,
    );
    const [last] = await tx
      .select({ sortOrder: checklist.sortOrder })
      .from(checklist)
      .where(
        and(
          eq(checklist.workItemId, id),
          eq(checklist.checklistKind, data.checklistKind),
        ),
      )
      .orderBy(desc(checklist.sortOrder))
      .limit(1);
    const item = requireRecord(
      await tx
        .insert(checklist)
        .values({
          ...data,
          workItemId: id,
          sortOrder: (last?.sortOrder ?? -1) + 1,
          source: 'custom',
          createdBy: actor,
          updatedBy: actor,
        })
        .returning(),
      'Checklist item',
    );
    await updateLockedItem(tx, id, actor);
    await recordHistory(
      tx,
      id,
      actor,
      'checklist_changed',
      'Added checklist item',
      { ...data, itemId: item.id },
    );
    return item;
  });
}

export async function updateChecklistItem(
  db: PgliteDatabase,
  id: string,
  itemId: string,
  input: unknown,
) {
  const data = validate(UpdateChecklistItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockEditableWorkItem(tx, id);
    const scope = and(eq(checklist.id, itemId), eq(checklist.workItemId, id));
    const existing = requireRecord(
      await tx.select().from(checklist).where(scope),
      'Checklist item',
    );
    await requireChecklistKind(tx, item, existing.checklistKind);
    if (existing.source === 'template' && data.label !== undefined)
      throw new ConflictError(
        'Template labels cannot be edited on a work item.',
      );
    if (data.sortOrder !== undefined && data.sortOrder !== existing.sortOrder) {
      const siblings = await tx
        .select({ id: checklist.id })
        .from(checklist)
        .where(
          and(
            eq(checklist.workItemId, id),
            eq(checklist.checklistKind, existing.checklistKind),
          ),
        )
        .orderBy(asc(checklist.sortOrder), asc(checklist.id));
      const order = siblings.filter((row) => row.id !== itemId);
      order.splice(data.sortOrder, 0, { id: itemId });
      for (const [sortOrder, sibling] of order.entries()) {
        await tx
          .update(checklist)
          .set({ sortOrder, updatedBy: actor })
          .where(eq(checklist.id, sibling.id));
      }
    }
    const updated = requireRecord(
      await tx
        .update(checklist)
        .set({ status: data.status, label: data.label, updatedBy: actor })
        .where(scope)
        .returning(),
      'Checklist item',
    );
    await updateLockedItem(tx, id, actor);
    await recordHistory(
      tx,
      id,
      actor,
      'checklist_changed',
      'Updated checklist item',
      {
        itemId,
        previousStatus: existing.status,
        status: updated.status,
        previousLabel: existing.label,
        label: updated.label,
        previousSortOrder: existing.sortOrder,
        sortOrder: updated.sortOrder,
      },
    );
    return updated;
  });
}

export function deleteChecklistItem(
  db: PgliteDatabase,
  id: string,
  itemId: string,
) {
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockEditableWorkItem(tx, id);
    const scope = and(eq(checklist.id, itemId), eq(checklist.workItemId, id));
    const existing = requireRecord(
      await tx.select().from(checklist).where(scope),
      'Checklist item',
    );
    await requireChecklistKind(tx, item, existing.checklistKind);
    if (existing.source === 'template')
      throw new ConflictError(
        'Template items cannot be removed; mark as N/A instead',
      );
    await tx.delete(checklist).where(scope);
    await updateLockedItem(tx, id, actor);
    await recordHistory(
      tx,
      id,
      actor,
      'checklist_changed',
      'Removed checklist item',
      { itemId, label: existing.label, checklistKind: existing.checklistKind },
    );
    return { deletedId: itemId };
  });
}

function reproWrite<T>(
  db: PgliteDatabase,
  id: string,
  operation: (tx: OrganizationTransaction, actor: string) => Promise<T>,
) {
  return workItemWrite(db, async (tx, actor) => {
    if ((await lockEditableWorkItem(tx, id)).itemType !== 'bug')
      throw new ValidationError('Only Bugs have steps to reproduce.');
    const result = await operation(tx, actor);
    await updateLockedItem(tx, id, actor);
    await recordHistory(
      tx,
      id,
      actor,
      'bug_report_changed',
      'Updated steps to reproduce',
    );
    return result;
  });
}

export async function addReproStep(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const data = validate(CreateReproStepSchema, input);
  return reproWrite(db, id, async (tx, actor) => {
    const [last] = await tx
      .select({ sortOrder: repro.sortOrder })
      .from(repro)
      .where(eq(repro.workItemId, id))
      .orderBy(desc(repro.sortOrder))
      .limit(1);
    return requireRecord(
      await tx
        .insert(repro)
        .values({
          ...data,
          workItemId: id,
          sortOrder: (last?.sortOrder ?? -1) + 1,
          createdBy: actor,
          updatedBy: actor,
        })
        .returning(),
      'Reproduction step',
    );
  });
}

export async function updateReproStep(
  db: PgliteDatabase,
  id: string,
  stepId: string,
  input: unknown,
) {
  const data = validate(UpdateReproStepSchema, input);
  return reproWrite(db, id, async (tx, actor) =>
    requireRecord(
      await tx
        .update(repro)
        .set({ ...data, updatedBy: actor })
        .where(and(eq(repro.id, stepId), eq(repro.workItemId, id)))
        .returning(),
      'Reproduction step',
    ),
  );
}

async function saveStepOrder(
  tx: OrganizationTransaction,
  orderedIds: readonly string[],
  actor: string,
) {
  for (const [sortOrder, stepId] of orderedIds.entries())
    await tx
      .update(repro)
      .set({ sortOrder, updatedBy: actor })
      .where(eq(repro.id, stepId));
}

export async function reorderReproSteps(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const { orderedIds } = validate(ReorderIdsSchema, input);
  return reproWrite(db, id, async (tx, actor) => {
    selectedOrder(
      orderedIds,
      await tx
        .select({ id: repro.id })
        .from(repro)
        .where(eq(repro.workItemId, id)),
    );
    await saveStepOrder(tx, orderedIds, actor);
    return { orderedIds };
  });
}

export function deleteReproStep(
  db: PgliteDatabase,
  id: string,
  stepId: string,
) {
  return reproWrite(db, id, async (tx, actor) => {
    requireRecord(
      await tx
        .delete(repro)
        .where(and(eq(repro.id, stepId), eq(repro.workItemId, id)))
        .returning(),
      'Reproduction step',
    );
    const remaining = await tx
      .select({ id: repro.id })
      .from(repro)
      .where(eq(repro.workItemId, id))
      .orderBy(asc(repro.sortOrder), asc(repro.id));
    await saveStepOrder(
      tx,
      remaining.map(({ id }) => id),
      actor,
    );
    return { deletedId: stepId };
  });
}

export async function addComment(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const { body } = validate(CreateCommentSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockEditableWorkItem(tx, id);
    const comment = requireRecord(
      await tx
        .insert(workItemComments)
        .values({
          body,
          workItemId: id,
          createdBy: actor,
          updatedBy: actor,
        })
        .returning(),
      'Comment',
    );
    await updateLockedItem(tx, id, actor);
    return comment;
  });
}

export async function attachTag(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const data = validate(AttachTagSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockEditableWorkItem(tx, id);
    const tag =
      'tagId' in data
        ? requireRecord(
            await tx
              .select({ id: tags.id, name: tags.name })
              .from(tags)
              .where(eq(tags.id, data.tagId))
              .for('key share'),
            'Tag',
          )
        : await findOrCreateTag(tx, data.name, actor);
    const rows = await tx
      .insert(workItemTags)
      .values({ workItemId: id, tagId: tag.id, createdBy: actor })
      .onConflictDoNothing()
      .returning({ tagId: workItemTags.tagId });
    if (rows.length) await updateLockedItem(tx, id, actor);
    return { tag, attached: rows.length > 0 };
  });
}

export function detachTag(db: PgliteDatabase, id: string, tagId: string) {
  return workItemWrite(db, async (tx, actor) => {
    await lockEditableWorkItem(tx, id);
    requireRecord(
      await tx
        .delete(workItemTags)
        .where(
          and(eq(workItemTags.workItemId, id), eq(workItemTags.tagId, tagId)),
        )
        .returning(),
      'Work item Tag',
    );
    await updateLockedItem(tx, id, actor);
    return { detachedTagId: tagId };
  });
}
