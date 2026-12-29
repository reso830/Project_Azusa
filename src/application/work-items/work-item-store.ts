import { and, asc, eq, inArray, max, or, sql, type SQL } from 'drizzle-orm';
import {
  linkedExternalIdsInTx,
  reconcileUndatedExternalLandingSprintsInTx,
} from '../dependencies/external-placement-reconcile';
import {
  reconcileIrrelevantDependencyRiskLinksInTx,
  reconcileRiskLinksForTargetsInTx,
} from '../pi-brief/brief-guards';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  BACKLOG_RANK_STEP,
  computeNextBottomRank,
} from '@/domain/backlog/ranking';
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
  features,
  workItemDependencies,
  teams,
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
import type { SprintStartedCheck } from '../backlog/sprint-change';

export type WorkItem = typeof workItems.$inferSelect;
export type WorkItemInsert = typeof workItems.$inferInsert;
export type WorkItemCategoryRow = typeof categories.$inferSelect;
export type CommitmentHistoryCheck = (
  tx: OrganizationTransaction,
  id: string,
) => boolean | Promise<boolean>;
export type WorkItemOptions = {
  today?: string;
  tz?: string;
  isSprintStarted?: SprintStartedCheck;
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

export async function lockTeamForRanking(
  tx: OrganizationTransaction,
  teamId: string,
) {
  requireRecord(
    await tx
      .select({ id: teams.id })
      .from(teams)
      .where(eq(teams.id, teamId))
      .for('update'),
    'Team',
  );
}

export async function lockTeamsForTransfer(
  tx: OrganizationTransaction,
  fromTeamId: string,
  toTeamId: string,
) {
  await tx
    .select({ id: teams.id })
    .from(teams)
    .where(inArray(teams.id, [fromTeamId, toTeamId]))
    .orderBy(asc(teams.id))
    .for('update');
}

export async function lockItemWithTeamLock(
  tx: OrganizationTransaction,
  id: string,
  toTeamId?: string,
) {
  const { teamId } = requireRecord(
    await tx
      .select({ teamId: workItems.teamId })
      .from(workItems)
      .where(eq(workItems.id, id)),
    'Work item',
  );
  if (toTeamId === undefined) await lockTeamForRanking(tx, teamId);
  else await lockTeamsForTransfer(tx, teamId, toTeamId);

  const item = await lockWorkItem(tx, id);
  if (item.teamId !== teamId)
    throw new ConflictError(
      'Work item changed Teams; refresh before retrying.',
    );
  return item;
}

// The caller holds the Team lock. Raw updates leave unrelated audit fields intact.
export async function rebalanceTeamBacklogRanks(
  tx: OrganizationTransaction,
  teamId: string,
) {
  await tx.execute(sql`
    WITH ranked AS (
      SELECT id, row_number() OVER (ORDER BY backlog_rank) AS position
      FROM work_items
      WHERE team_id = ${teamId}
    )
    UPDATE work_items AS item
    SET backlog_rank = -ranked.position
    FROM ranked
    WHERE item.id = ranked.id
  `);
  await tx.execute(sql`
    UPDATE work_items
    SET backlog_rank = -backlog_rank * ${BACKLOG_RANK_STEP}
    WHERE team_id = ${teamId}
  `);
}

export async function allocateNextBottomBacklogRank(
  tx: OrganizationTransaction,
  teamId: string,
) {
  async function readBottomRank() {
    const [row] = await tx
      .select({ maxRank: max(workItems.backlogRank) })
      .from(workItems)
      .where(eq(workItems.teamId, teamId));
    return computeNextBottomRank(row?.maxRank ?? null);
  }

  const next = await readBottomRank();
  if ('rank' in next) return next.rank;
  await rebalanceTeamBacklogRanks(tx, teamId);
  const rebalanced = await readBottomRank();
  if ('rank' in rebalanced) return rebalanced.rank;
  throw new ConflictError('The Team backlog has no room for another rank.');
}

export async function lockEditableWorkItem(
  tx: OrganizationTransaction,
  id: string,
) {
  const item = await lockWorkItem(tx, id);
  await assertWorkItemEditable(tx, item);
  return item;
}

export async function assertWorkItemEditable(
  tx: OrganizationTransaction,
  item: WorkItem,
) {
  if (item.stateId) {
    const [state] = await tx
      .select({ slug: workflowStates.slug })
      .from(workflowStates)
      .where(eq(workflowStates.id, item.stateId));
    if (state?.slug === 'closed')
      throw new ConflictError('Reopen the work item before editing it.');
  }
}

export function touchFields(actor: string) {
  return {
    updatedBy: actor,
    updatedAt: new Date(),
    mutationVersion: sql<number>`${workItems.mutationVersion} + 1`,
  };
}

export async function linkedInternalIdsInTx(
  tx: OrganizationTransaction,
  id: string,
) {
  const rows = await tx
    .select({ id: workItemDependencies.id })
    .from(workItemDependencies)
    .where(
      or(
        eq(workItemDependencies.fromWorkItemId, id),
        eq(workItemDependencies.toWorkItemId, id),
      ),
    );
  return rows.map((row) => row.id);
}

async function effectivePi(tx: OrganizationTransaction, id: string) {
  const [row] = await tx
    .select({ piId: workItems.piId, featurePiId: features.piId })
    .from(workItems)
    .leftJoin(features, eq(features.id, workItems.featureId))
    .where(eq(workItems.id, id));
  return row?.piId ?? row?.featurePiId ?? null;
}

export async function updateLockedItem(
  tx: OrganizationTransaction,
  id: string,
  actor: string,
  patch: Partial<WorkItemInsert> = {},
) {
  const checkPi = patch.piId !== undefined || patch.featureId !== undefined;
  const previousPi = checkPi ? await effectivePi(tx, id) : null;
  const item = requireRecord(
    await tx
      .update(workItems)
      .set({ ...patch, ...touchFields(actor) })
      .where(eq(workItems.id, id))
      .returning(),
    'Work item',
  );
  const moved =
    patch.teamId !== undefined ||
    (checkPi &&
      previousPi !==
        (item.piId ?? (item.featureId ? await effectivePi(tx, id) : null)));
  const scheduleChanged =
    patch.sprintId !== undefined || patch.isRemoved !== undefined;
  if (moved || scheduleChanged) {
    const external = await linkedExternalIdsInTx(tx, id);
    if (scheduleChanged)
      await reconcileUndatedExternalLandingSprintsInTx(tx, external, actor);
    if (moved) {
      const summary = 'Work item ' + item.workItemKey + ' moved out of scope';
      await reconcileRiskLinksForTargetsInTx(
        tx,
        'work_item',
        [id],
        actor,
        summary,
        'moved',
      );
      await reconcileIrrelevantDependencyRiskLinksInTx(
        tx,
        await linkedInternalIdsInTx(tx, id),
        external,
        actor,
        summary,
      );
    }
  }
  return item;
}

export async function insertWorkItem(
  tx: OrganizationTransaction,
  actor: string,
  values: Omit<WorkItemInsert, 'workItemKey' | 'backlogRank'> & {
    backlogRank?: number;
  },
) {
  let backlogRank = values.backlogRank;
  if (backlogRank === undefined) {
    await lockTeamForRanking(tx, values.teamId);
    backlogRank = await allocateNextBottomBacklogRank(tx, values.teamId);
  }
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
        backlogRank,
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
