import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { getServerTodayIsoDate } from '@/domain/calendar/iso-week';
import {
  deriveWorkItemLayout,
  deriveWorkItemTypeFromCategory,
  type BugFields,
  type UserStoryFields,
  type WorkItemLayout,
} from '@/domain/work-items';
import {
  categories,
  workflowStates,
  workflows,
  workflowStateOrder,
  workItemChecklistItems,
  workItemChecklistTemplates,
  workItemHistoryEvents,
  workItemKeySequences,
  workItems,
  workItemStateChanges,
  workItemTeamChanges,
} from '@/persistence/schema';
import {
  ConflictError,
  requireRecord,
  ValidationError,
  writeOrganization,
  type OrganizationTransaction,
} from '../organization/errors';
import { resolveWorkItemActor } from './actor-resolver';

export type WorkItem = typeof workItems.$inferSelect;
export type WorkItemInsert = typeof workItems.$inferInsert;
export type WorkItemCategoryRow = typeof categories.$inferSelect;
export type CommitmentHistoryCheck = (
  tx: OrganizationTransaction,
  id: string,
) => boolean | Promise<boolean>;
export type WorkItemOptions = {
  today?: string;
  hasCommitmentHistory?: CommitmentHistoryCheck;
};

export function workItemWrite<T>(
  db: PgliteDatabase,
  operation: (tx: OrganizationTransaction, actor: string) => Promise<T>,
) {
  return writeOrganization(db, async (tx) =>
    operation(tx, await resolveWorkItemActor(tx)),
  );
}

export function itemToday(options: WorkItemOptions) {
  return options.today ?? getServerTodayIsoDate();
}

export async function getCategory(db: PgliteDatabase, id: string) {
  return requireRecord(
    await db.select().from(categories).where(eq(categories.id, id)),
    'Category',
  );
}

export function categoryType(category: WorkItemCategoryRow) {
  if (category.kind !== 'development' || category.semanticRole === null)
    throw new ValidationError('Choose a development category.');
  return deriveWorkItemTypeFromCategory(category);
}

export async function getWorkflow(
  db: PgliteDatabase,
  category: WorkItemCategoryRow,
) {
  if (!category.workflowId)
    throw new ConflictError('The category has no assigned workflow.');
  const workflow = requireRecord(
    await db
      .select({ id: workflows.id, name: workflows.name })
      .from(workflows)
      .where(
        and(
          eq(workflows.id, category.workflowId),
          eq(workflows.trainId, category.trainId),
        ),
      ),
    'Workflow',
  );
  const states = await db
    .select({
      id: workflowStates.id,
      slug: workflowStates.slug,
      name: workflowStates.name,
      stateType: workflowStates.stateType,
      color: workflowStates.color,
    })
    .from(workflowStateOrder)
    .innerJoin(
      workflowStates,
      eq(workflowStateOrder.stateId, workflowStates.id),
    )
    .where(eq(workflowStateOrder.workflowId, workflow.id))
    .orderBy(asc(workflowStateOrder.sortOrder));
  if (!states.length)
    throw new ConflictError('The assigned workflow has no states.');
  return { ...workflow, states };
}

export async function lockWorkItem(tx: OrganizationTransaction, id: string) {
  return requireRecord(
    await tx.select().from(workItems).where(eq(workItems.id, id)).for('update'),
    'Work item',
  );
}

export async function lockEditableWorkItem(
  tx: OrganizationTransaction,
  id: string,
) {
  const item = await lockWorkItem(tx, id);
  if (item.stateId) {
    const [state] = await tx
      .select({ slug: workflowStates.slug })
      .from(workflowStates)
      .where(eq(workflowStates.id, item.stateId));
    if (state?.slug === 'closed')
      throw new ConflictError('Reopen the work item before editing it.');
  }
  return item;
}

export function touchFields(actor: string) {
  return {
    updatedBy: actor,
    updatedAt: new Date(),
    mutationVersion: sql<number>`${workItems.mutationVersion} + 1`,
  };
}

export async function updateLockedItem(
  tx: OrganizationTransaction,
  id: string,
  actor: string,
  patch: Partial<WorkItemInsert> = {},
) {
  return requireRecord(
    await tx
      .update(workItems)
      .set({ ...patch, ...touchFields(actor) })
      .where(eq(workItems.id, id))
      .returning(),
    'Work item',
  );
}

export async function insertWorkItem(
  tx: OrganizationTransaction,
  actor: string,
  values: Omit<WorkItemInsert, 'workItemKey'>,
) {
  const { lastNumber } = requireRecord(
    await tx
      .update(workItemKeySequences)
      .set({
        lastNumber: sql`${workItemKeySequences.lastNumber} + 1`,
        updatedBy: actor,
      })
      .where(eq(workItemKeySequences.scope, 'global'))
      .returning({ lastNumber: workItemKeySequences.lastNumber }),
    'Work item key sequence',
  );
  return requireRecord(
    await tx
      .insert(workItems)
      .values({
        ...values,
        workItemKey: `WI-${lastNumber}`,
        createdBy: actor,
        updatedBy: actor,
      })
      .returning(),
    'Work item',
  );
}

export function recordHistory(
  tx: OrganizationTransaction,
  workItemId: string,
  actor: string,
  eventType: typeof workItemHistoryEvents.$inferInsert.eventType,
  summary: string,
  payloadJson: typeof workItemHistoryEvents.$inferInsert.payloadJson = {},
) {
  return tx
    .insert(workItemHistoryEvents)
    .values({ workItemId, recordedBy: actor, eventType, summary, payloadJson });
}

export function recordStateChange(
  tx: OrganizationTransaction,
  actor: string,
  before: WorkItem | null,
  after: WorkItem,
  reason?: string,
  note?: string | null,
) {
  return tx.insert(workItemStateChanges).values({
    workItemId: after.id,
    changedBy: actor,
    fromStateId: before?.stateId,
    fromIsRemoved: before?.isRemoved,
    toStateId: after.stateId,
    toIsRemoved: after.isRemoved,
    reason,
    note,
  });
}

export async function copyTeamTemplates(
  tx: OrganizationTransaction,
  item: WorkItem,
  layout: WorkItemLayout,
  actor: string,
  onlyDor = false,
) {
  const rows = await tx
    .select()
    .from(workItemChecklistTemplates)
    .where(
      and(
        eq(workItemChecklistTemplates.teamId, item.teamId),
        eq(workItemChecklistTemplates.layoutKind, layout),
        onlyDor
          ? eq(workItemChecklistTemplates.checklistKind, 'dor')
          : undefined,
      ),
    );
  if (rows.length)
    await tx.insert(workItemChecklistItems).values(
      rows.map(({ checklistKind, label, sortOrder }) => ({
        workItemId: item.id,
        checklistKind,
        label,
        sortOrder,
        source: 'template' as const,
        createdBy: actor,
        updatedBy: actor,
      })),
    );
  return rows.length;
}

export function userStoryFields(item: WorkItem): UserStoryFields {
  return {
    asA: item.userStoryAsA,
    iWant: item.userStoryIWant,
    soThat: item.userStorySoThat,
  };
}

export function bugFields(item: WorkItem): BugFields {
  return {
    severity: item.bugSeverity,
    environment: item.bugEnvironment,
    version: item.bugVersion,
    deviceOs: item.bugDeviceOs,
    expectedResult: item.bugExpectedResult,
    actualResult: item.bugActualResult,
    rootCauseType: item.bugRootCauseType,
    rootCause: item.bugRootCause,
  };
}

export function userStoryColumns(fields: UserStoryFields = {}) {
  return {
    userStoryAsA: fields.asA,
    userStoryIWant: fields.iWant,
    userStorySoThat: fields.soThat,
  };
}

export function bugColumns(fields: BugFields = {}) {
  return {
    bugSeverity: fields.severity,
    bugEnvironment: fields.environment,
    bugVersion: fields.version,
    bugDeviceOs: fields.deviceOs,
    bugExpectedResult: fields.expectedResult,
    bugActualResult: fields.actualResult,
    bugRootCauseType: fields.rootCauseType,
    bugRootCause: fields.rootCause,
  };
}

export async function getItemLayout(
  tx: OrganizationTransaction,
  item: WorkItem,
) {
  return deriveWorkItemLayout(
    item.itemType,
    (await getCategory(tx, item.categoryId)).semanticRole,
  );
}

export function selectedOrder(
  orderedIds: readonly string[],
  rows: readonly { id: string }[],
) {
  const existing = new Set(rows.map(({ id }) => id));
  if (
    orderedIds.length !== existing.size ||
    orderedIds.some((id) => !existing.has(id))
  )
    throw new ValidationError('Provide all IDs in this list exactly once.');
}

export function readChecklists(db: PgliteDatabase, itemId: string) {
  return db
    .select()
    .from(workItemChecklistItems)
    .where(eq(workItemChecklistItems.workItemId, itemId))
    .orderBy(
      asc(workItemChecklistItems.sortOrder),
      asc(workItemChecklistItems.id),
    );
}

export async function guardWorkItemReferences(
  tx: OrganizationTransaction,
  scope: SQL,
  entity: string,
  history?: SQL,
) {
  const current = await tx.$count(workItems, scope);
  if (current)
    throw new ConflictError(
      `This ${entity} is referenced by ${current} work item${current === 1 ? '' : 's'}.`,
    );
  if (history && (await tx.$count(workItemTeamChanges, history)))
    throw new ConflictError(
      `This ${entity} is referenced by work item Team Change history.`,
    );
}

export async function reconcileFeatureWorkItems(
  tx: OrganizationTransaction,
  featureIds: string[],
  projectId: string,
  actor: string,
) {
  if (!featureIds.length) return;
  const previous = await tx
    .select({ id: workItems.id, projectId: workItems.projectId })
    .from(workItems)
    .where(
      and(
        inArray(workItems.featureId, featureIds),
        sql`${workItems.projectId} <> ${projectId}`,
      ),
    )
    .orderBy(asc(workItems.id))
    .for('update');
  if (!previous.length) return;
  await tx
    .update(workItems)
    .set({ projectId, ...touchFields(actor) })
    .where(
      inArray(
        workItems.id,
        previous.map(({ id }) => id),
      ),
    );
  await tx.insert(workItemHistoryEvents).values(
    previous.map((item) => ({
      workItemId: item.id,
      eventType: 'planning_changed' as const,
      summary: 'Project changed with the parent Feature',
      recordedBy: actor,
      payloadJson: { previousProjectId: item.projectId, projectId },
    })),
  );
}
