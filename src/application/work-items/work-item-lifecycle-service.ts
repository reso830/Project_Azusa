import { invalidateWorkItemBoardPlacementsInTx } from '../pi-board/placement-store';
import {
  linkedExternalIdsInTx,
  reconcileUndatedExternalLandingSprintsInTx,
} from '../dependencies/external-placement-reconcile';
import {
  affectedWorkItemRisksInTx,
  reconcileIrrelevantDependencyRiskLinksInTx,
  reconcileRiskLinksForTargetsInTx,
} from '../pi-brief/brief-guards';
import {
  copyWorkItemDependenciesInTx,
  lockCounterparts,
  lockedExternals,
  prepareDependencyDeletion,
} from '../dependencies/dependency-service';
import { asc, eq } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  buildChangeTypePreview,
  buildDroppedFieldsSnapshot,
  ChangeTypeSchema,
  CloseWorkItemSchema,
  deriveWorkItemLayout,
  DeleteWorkItemSchema,
  DuplicateWorkItemSchema,
  findIncompleteCloseItems,
  isRemovedReasonForType,
  MoveTeamSchema,
  RemoveWorkItemSchema,
  resolveRecategorizedState,
  resolveReopenState,
  RestoreWorkItemSchema,
} from '@/domain/work-items';
import {
  categories,
  features,
  projects,
  teams,
  trains,
  workItemChecklistItems,
  workItemReproSteps,
  workItems,
  workItemTags,
  workItemTeamChanges,
} from '@/persistence/schema';
import {
  ConflictError,
  PreviewConflict,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  type OrganizationTransaction,
} from '../organization/errors';
import { readWorkItemDetail } from './work-item-read-service';
import { applySprintChangeInTx } from '../backlog/sprint-change';
import {
  allocateNextBottomBacklogRank,
  assertWorkItemEditable,
  bugColumns,
  bugFields,
  categoryType,
  copyTeamTemplates,
  getCategory,
  getWorkflow,
  insertWorkItem,
  linkedInternalIdsInTx,
  lockEditableWorkItem,
  lockItemWithTeamLock,
  lockWorkItem,
  readChecklists,
  recordHistory,
  recordStateChange,
  updateLockedItem,
  userStoryColumns,
  userStoryFields,
  workItemWrite,
  type WorkItem,
  type WorkItemInsert,
  type WorkItemOptions,
} from './work-item-store';

async function transition(
  tx: OrganizationTransaction,
  before: WorkItem,
  patch: Partial<WorkItemInsert>,
  actor: string,
  event: 'closed' | 'reopened' | 'removed' | 'restored',
  message: string,
  options: WorkItemOptions,
  removal?: { reason: string; note?: string | null },
) {
  const after = await updateLockedItem(tx, before.id, actor, patch);
  await recordStateChange(
    tx,
    actor,
    before,
    after,
    removal?.reason,
    removal?.note,
  );
  await recordHistory(tx, after.id, actor, event, message, {
    fromStateId: before.stateId,
    toStateId: after.stateId,
    fromIsRemoved: before.isRemoved,
    toIsRemoved: after.isRemoved,
    ...removal,
  });
  return readWorkItemDetail(tx, after.id, options);
}

export async function closeWorkItem(
  db: PgliteDatabase,
  id: string,
  input: unknown = {},
  options: WorkItemOptions = {},
) {
  const { force } = validate(CloseWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockWorkItem(tx, id);
    if (item.isRemoved)
      throw new ConflictError('Restore the work item before closing it.');
    const category = await getCategory(tx, item.categoryId);
    const workflow = await getWorkflow(tx, category);
    const closed = requireRecord(
      workflow.states.filter(({ slug }) => slug === 'closed'),
      'Closed state',
    );
    if (item.stateId === closed.id)
      throw new ConflictError('The work item is already Closed.');
    const incomplete = findIncompleteCloseItems(
      deriveWorkItemLayout(item.itemType, category.semanticRole),
      await readChecklists(tx, id),
    );
    if (!force && incomplete.length)
      return {
        requiresConfirmation: true as const,
        incompleteItems: incomplete.map(({ id, checklistKind, label }) => ({
          id,
          checklistKind,
          label,
        })),
      };
    return {
      requiresConfirmation: false as const,
      workItem: await transition(
        tx,
        item,
        { stateId: closed.id },
        actor,
        'closed',
        'Closed work item',
        options,
      ),
    };
  });
}

export function reopenWorkItem(
  db: PgliteDatabase,
  id: string,
  options: WorkItemOptions = {},
) {
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockWorkItem(tx, id);
    const workflow = await getWorkflow(
      tx,
      await getCategory(tx, item.categoryId),
    );
    if (
      item.isRemoved ||
      !workflow.states.some(
        ({ id, slug }) => slug === 'closed' && id === item.stateId,
      )
    )
      throw new ConflictError('Only a Closed work item can be reopened.');
    const reopen = resolveReopenState(item.itemType, workflow.states);
    return transition(
      tx,
      item,
      { stateId: reopen.id },
      actor,
      'reopened',
      'Reopened work item',
      options,
    );
  });
}

export async function removeWorkItem(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { reason, note } = validate(RemoveWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockEditableWorkItem(tx, id);
    if (item.isRemoved)
      throw new ConflictError('The work item is already Removed.');
    await invalidateWorkItemBoardPlacementsInTx(tx, [id]);
    if (!isRemovedReasonForType(item.itemType, reason))
      throw new ValidationError(
        'Choose a Removal reason for this work item type.',
      );
    return transition(
      tx,
      item,
      {
        stateId: null,
        isRemoved: true,
        removedReason: reason,
        removedNote: note ?? null,
      },
      actor,
      'removed',
      'Removed work item',
      options,
      { reason, note: note ?? null },
    );
  });
}

export async function restoreWorkItem(
  db: PgliteDatabase,
  id: string,
  input: unknown = {},
  options: WorkItemOptions = {},
) {
  const { stateId } = validate(RestoreWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockItemWithTeamLock(tx, id);
    if (!item.isRemoved)
      throw new ConflictError('Only a Removed work item can be restored.');
    const workflow = await getWorkflow(
      tx,
      await getCategory(tx, item.categoryId),
    );
    const target = stateId
      ? workflow.states.find(({ id }) => id === stateId)
      : workflow.states[0];
    if (!target || target.slug === 'closed')
      throw new ValidationError(
        'Choose a non-Closed state from the assigned workflow.',
      );
    await invalidateWorkItemBoardPlacementsInTx(tx, [id]);
    return transition(
      tx,
      item,
      {
        stateId: target.id,
        isRemoved: false,
        removedReason: null,
        removedNote: null,
        backlogRank: await allocateNextBottomBacklogRank(tx, item.teamId),
      },
      actor,
      'restored',
      'Restored work item',
      options,
    );
  });
}

type Confirmation = typeof DeleteWorkItemSchema._output;

async function verifyWorkItemImpact(
  tx: OrganizationTransaction,
  item: WorkItem,
  operation: 'delete' | 'move',
  confirmation: Confirmation,
) {
  const { expectedMutationVersion, expectedAffectedRiskIds: ids } =
    confirmation;
  const stale =
    expectedMutationVersion !== undefined &&
    item.mutationVersion !== expectedMutationVersion;
  if (!stale && !ids) return;
  // Lock order: work items, external dependencies, risks.
  if (operation === 'delete') await lockCounterparts(tx, item.id);
  const external = await lockedExternals(tx, item.id);
  const currentAffectedRisks = await affectedWorkItemRisksInTx(
    tx,
    [item.id],
    await linkedInternalIdsInTx(tx, item.id),
    external.map((e) => e.id),
    operation,
  );
  if (
    stale ||
    (ids &&
      (new Set(ids).size !== currentAffectedRisks.length ||
        currentAffectedRisks.some((r) => !ids.includes(r.riskId))))
  )
    throw new PreviewConflict(
      'Work item changed since preview; refresh ' +
        (operation === 'move' ? 'Move' : 'Delete') +
        ' dialog before confirming',
      { currentAffectedRisks },
    );
}

async function deleteLockedItem(
  tx: OrganizationTransaction,
  item: WorkItem,
  options: WorkItemOptions,
  actor: string,
) {
  // F012/F013 supply this callback once authoritative commitment tables exist.
  if (await options.hasCommitmentHistory?.(tx, item.id))
    throw new ConflictError('In a PI or Sprint commitment: use Remove.');
  await invalidateWorkItemBoardPlacementsInTx(tx, [item.id]);
  await prepareDependencyDeletion(tx, item.id, actor);
  const external = await linkedExternalIdsInTx(tx, item.id);
  const summary = 'Work item ' + item.workItemKey + ' deleted';
  await reconcileRiskLinksForTargetsInTx(
    tx,
    'internal_dependency',
    await linkedInternalIdsInTx(tx, item.id),
    actor,
    summary,
  );
  await reconcileIrrelevantDependencyRiskLinksInTx(
    tx,
    [],
    external,
    actor,
    summary,
    item.id,
  );
  await reconcileRiskLinksForTargetsInTx(
    tx,
    'work_item',
    [item.id],
    actor,
    summary,
  );
  await reconcileUndatedExternalLandingSprintsInTx(
    tx,
    external,
    actor,
    item.id,
  );
  await tx.delete(workItems).where(eq(workItems.id, item.id));
  return { id: item.id, workItemKey: item.workItemKey };
}

export async function deleteWorkItem(
  db: PgliteDatabase,
  id: string,
  input: unknown = {},
  options: WorkItemOptions = {},
) {
  const confirmation = validate(DeleteWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockWorkItem(tx, id);
    await verifyWorkItemImpact(tx, item, 'delete', confirmation);
    return {
      deleted: true as const,
      ...(await deleteLockedItem(tx, item, options, actor)),
    };
  });
}

export function undoDuplicateWorkItem(
  db: PgliteDatabase,
  id: string,
  options: WorkItemOptions = {},
) {
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockWorkItem(tx, id);
    if (!item.createdByDuplicate)
      throw new ConflictError('Only items created by Duplicate can be undone');
    if (item.mutationVersion !== 0)
      throw new ConflictError('Copy was already edited and cannot be undone.');
    return {
      undone: true as const,
      ...(await deleteLockedItem(tx, item, options, actor)),
    };
  });
}

const emptyStory = { asA: null, iWant: null, soThat: null };
const emptyBug = {
  severity: null,
  environment: null,
  version: null,
  deviceOs: null,
  expectedResult: null,
  actualResult: null,
  rootCauseType: null,
  rootCause: null,
};

export async function changeWorkItemType(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(ChangeTypeSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockEditableWorkItem(tx, id);
    if (item.isRemoved)
      throw new ConflictError('Restore the work item before changing its type');
    const source = await getCategory(tx, item.categoryId);
    const target = await getCategory(tx, data.targetCategoryId);
    if (target.trainId !== item.trainId)
      throw new ValidationError('Choose a category in the current ART.');
    requireActive(target, 'Category');
    if (categoryType(target) === item.itemType)
      throw new ValidationError(
        'Choose a category for a different work item type.',
      );
    const sourceWorkflow = await getWorkflow(tx, source);
    const currentState = requireRecord(
      sourceWorkflow.states.filter(({ id }) => id === item.stateId),
      'Current workflow state',
    );
    const targetWorkflow = await getWorkflow(tx, target);
    const reproSteps = await tx
      .select()
      .from(workItemReproSteps)
      .where(eq(workItemReproSteps.workItemId, id));
    const checklist = await readChecklists(tx, id);
    const itemForPreview = {
      ...item,
      state: currentState,
      userStory: userStoryFields(item),
      bug: bugFields(item),
    };
    const preview = buildChangeTypePreview(
      itemForPreview,
      reproSteps,
      checklist,
      target,
      targetWorkflow.states,
    );
    if (data.preview) return preview;
    if (preview.confirmationToken !== data.confirmationToken)
      throw new ConflictError(
        'The work item or destination changed since preview. Refresh the preview before confirming.',
      );

    const droppedSnapshot = buildDroppedFieldsSnapshot(
      itemForPreview,
      reproSteps,
      checklist,
    );
    await tx
      .delete(workItemChecklistItems)
      .where(eq(workItemChecklistItems.workItemId, id));
    await tx
      .delete(workItemReproSteps)
      .where(eq(workItemReproSteps.workItemId, id));
    const after = await updateLockedItem(tx, id, actor, {
      ...userStoryColumns(emptyStory),
      ...bugColumns(emptyBug),
      itemType: preview.targetItemType,
      categoryId: target.id,
      stateId: preview.stateMapping.toState.id,
    });
    await copyTeamTemplates(tx, after, preview.targetLayout, actor);
    await recordStateChange(tx, actor, item, after);
    await recordHistory(
      tx,
      id,
      actor,
      'type_changed',
      'Changed work item type',
      {
        fromType: item.itemType,
        toType: after.itemType,
        fromCategoryName: source.name,
        toCategoryName: target.name,
        fromStateId: item.stateId,
        toStateId: after.stateId,
        droppedSnapshot,
      },
    );
    return readWorkItemDetail(tx, id, options);
  });
}

export async function moveWorkItemTeam(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(MoveTeamSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockItemWithTeamLock(tx, id, data.targetTeamId);
    await assertWorkItemEditable(tx, item);
    await verifyWorkItemImpact(tx, item, 'move', data);
    if (item.teamId === data.targetTeamId)
      throw new ValidationError('Choose a different Team.');
    const train = requireRecord(
      await tx.select().from(trains).where(eq(trains.id, data.targetTrainId)),
      'Destination ART',
    );
    const team = requireRecord(
      await tx.select().from(teams).where(eq(teams.id, data.targetTeamId)),
      'Destination Team',
    );
    if (team.trainId !== train.id)
      throw new ValidationError(
        'Destination Team must belong to the destination ART.',
      );
    requireActive(train, 'Destination ART');
    requireActive(team, 'Destination Team');
    let { projectId, categoryId, stateId } = item;
    if (train.id !== item.trainId) {
      if (!data.targetProjectId || !data.targetCategoryId)
        throw new ConflictError(
          'Choose a Project and a compatible Category in the destination ART.',
        );
      const [project] = await tx
        .select()
        .from(projects)
        .where(eq(projects.id, data.targetProjectId));
      if (!project || project.trainId !== train.id)
        throw new ConflictError('Destination Project is unavailable.');
      const [category] = await tx
        .select()
        .from(categories)
        .where(eq(categories.id, data.targetCategoryId));
      if (
        !category ||
        category.trainId !== train.id ||
        category.recordStatus !== 'active' ||
        category.kind !== 'development' ||
        categoryType(category) !== item.itemType
      )
        throw new ConflictError(
          'Choose an active, type-compatible Category in the destination ART.',
        );
      projectId = project.id;
      categoryId = category.id;
      if (!item.isRemoved) {
        const sourceWorkflow = await getWorkflow(
          tx,
          await getCategory(tx, item.categoryId),
        );
        const currentState = requireRecord(
          sourceWorkflow.states.filter(({ id }) => id === item.stateId),
          'Current workflow state',
        );
        stateId = resolveRecategorizedState(
          currentState,
          (await getWorkflow(tx, category)).states,
        ).id;
      }
    }
    const [feature] = item.featureId
      ? await tx
          .select({ key: features.featureKey, name: features.name })
          .from(features)
          .where(eq(features.id, item.featureId))
      : [];
    await invalidateWorkItemBoardPlacementsInTx(tx, [id]);
    const sprintChange = await applySprintChangeInTx(tx, item, null, actor, {
      ...options,
      skipHistoryWrite: true,
    });
    const after = await updateLockedItem(tx, id, actor, {
      ...sprintChange.patch,
      trainId: train.id,
      teamId: team.id,
      backlogRank: await allocateNextBottomBacklogRank(tx, team.id),
      projectId,
      categoryId,
      stateId,
      featureId: null,
      ownerId: null,
      piId: null,
      sprintId: null,
      milestoneId: null,
    });
    await tx.insert(workItemTeamChanges).values({
      workItemId: id,
      fromTrainId: item.trainId,
      fromTeamId: item.teamId,
      fromProjectId: item.projectId,
      toTrainId: after.trainId,
      toTeamId: after.teamId,
      toProjectId: after.projectId,
      clearedFeatureKey: feature?.key,
      clearedFeatureName: feature?.name,
      changedBy: actor,
    });
    if (stateId !== item.stateId)
      await recordStateChange(tx, actor, item, after);
    await recordHistory(
      tx,
      id,
      actor,
      'team_moved',
      sprintChange.stretchWasReset
        ? 'Moved work item to another Team; Sprint cleared and Stretch reset to Committed'
        : 'Moved work item to another Team',
      {
        fromTeamId: item.teamId,
        toTeamId: team.id,
        fromTrainId: item.trainId,
        toTrainId: train.id,
        fromProjectId: item.projectId,
        toProjectId: projectId,
        fromCategoryId: item.categoryId,
        toCategoryId: categoryId,
        clearedFeatureKey: feature?.key ?? null,
        clearedOwnerId: item.ownerId,
        clearedPiId: item.piId,
        clearedSprintId: item.sprintId,
        ...(sprintChange.stretchWasReset
          ? {
              fromCommitmentType: item.commitmentType,
              toCommitmentType: after.commitmentType,
              clearedStretchReason: item.stretchReason,
            }
          : {}),
        clearedMilestoneId: item.milestoneId,
      },
    );
    return readWorkItemDetail(tx, id, options);
  });
}

export async function duplicateWorkItem(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(DuplicateWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockItemWithTeamLock(tx, id);
    const category = await getCategory(tx, item.categoryId);
    requireActive(category, 'Category');
    requireActive(
      requireRecord(
        await tx.select().from(trains).where(eq(trains.id, item.trainId)),
        'ART',
      ),
      'ART',
    );
    requireActive(
      requireRecord(
        await tx.select().from(teams).where(eq(teams.id, item.teamId)),
        'Team',
      ),
      'Team',
    );
    const initial = requireRecord(
      (await getWorkflow(tx, category)).states,
      'Initial workflow state',
    );
    const copy = await insertWorkItem(tx, actor, {
      itemType: item.itemType,
      trainId: item.trainId,
      projectId: item.projectId,
      teamId: item.teamId,
      backlogRank: await allocateNextBottomBacklogRank(tx, item.teamId),
      categoryId: item.categoryId,
      featureId: item.featureId,
      title: data.title,
      stateId: initial.id,
      createdByDuplicate: true,
      relatedSourceItemId: data.linkRelated ? item.id : null,
      ...(data.copyDescription
        ? {
            description: item.description,
            ...userStoryColumns(userStoryFields(item)),
            ...bugColumns(bugFields(item)),
          }
        : {}),
    });
    const checklist = (await readChecklists(tx, id)).filter(
      ({ checklistKind }) =>
        checklistKind === 'ac'
          ? data.copyAc && item.itemType === 'story'
          : data.copyChecklists,
    );
    if (checklist.length)
      await tx.insert(workItemChecklistItems).values(
        checklist.map(({ checklistKind, label, source, sortOrder }) => ({
          workItemId: copy.id,
          checklistKind,
          label,
          source,
          status: 'not_done' as const,
          sortOrder,
          createdBy: actor,
          updatedBy: actor,
        })),
      );
    if (data.copyDescription && item.itemType === 'bug') {
      const rows = await tx
        .select()
        .from(workItemReproSteps)
        .where(eq(workItemReproSteps.workItemId, id))
        .orderBy(asc(workItemReproSteps.sortOrder), asc(workItemReproSteps.id));
      if (rows.length)
        await tx.insert(workItemReproSteps).values(
          rows.map(({ stepText, sortOrder }) => ({
            workItemId: copy.id,
            stepText,
            sortOrder,
            createdBy: actor,
            updatedBy: actor,
          })),
        );
    }
    if (data.copyTags) {
      const rows = await tx
        .select({ tagId: workItemTags.tagId })
        .from(workItemTags)
        .where(eq(workItemTags.workItemId, id));
      if (rows.length)
        await tx.insert(workItemTags).values(
          rows.map(({ tagId }) => ({
            workItemId: copy.id,
            tagId,
            createdBy: actor,
          })),
        );
    }
    await recordStateChange(tx, actor, null, copy);
    await recordHistory(
      tx,
      copy.id,
      actor,
      'created',
      'Created work item by duplication',
      { duplicatedFromKey: item.workItemKey },
    );
    if (data.copyDependencies)
      await copyWorkItemDependenciesInTx(
        tx,
        item.id,
        copy.id,
        copy.trainId,
        actor,
      );
    return readWorkItemDetail(tx, copy.id, options);
  });
}
