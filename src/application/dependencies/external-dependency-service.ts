import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { PgliteDatabase as Db } from 'drizzle-orm/pglite';
import {
  workItems as w,
  externalDependencies as ext,
  workItemExternalDependencies as links,
  iterations,
  features,
  riskLinks,
  risks,
  pis,
  teams,
  trains,
} from '@/persistence/schema';
import {
  CreateExternalDependencySchema,
  UpdateExternalDependencySchema,
  ListExternalDependenciesQuerySchema,
  LinkExternalDependencySchema,
  DeleteExternalDependencySchema,
  MoveExternalDependencySprintSchema,
  evaluateExternalCalendarStatus,
} from '@/domain/dependencies';
import { EXTERNAL_DEPENDENCIES_LANE } from '@/domain/pi-board';
import {
  ConflictError,
  PreviewConflict,
  ValidationError,
  requireRecord,
  requireActive,
  validate,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import {
  recordHistory,
  workItemWrite,
  type WorkItemOptions,
} from '../work-items/work-item-store';
import { resolveOperatorToday } from '../backlog/sprint-change';
import {
  invalidateExternalDependencyBoardPlacementsInTx,
  upsertBoardPlacement,
} from '../pi-board/placement-store';
import { readBoardInTx, materializeBoard } from '../pi-board/pi-board-service';
import { isWorkItemInTeamPi } from '@/domain/pi-brief/scoping';
import {
  listRisksLinkedToTargetInTx,
  reconcileIrrelevantDependencyRiskLinksInTx,
  reconcileRiskLinksForTargetsInTx,
} from '../pi-brief/brief-guards';
import {
  readLandingCalendarInTx,
  undatedLandingInTx,
} from './external-placement-reconcile';

type External = typeof ext.$inferSelect;
async function lock(tx: Tx, id: string, version?: number) {
  const current = requireRecord(
    await tx.select().from(ext).where(eq(ext.id, id)).for('update'),
    'External dependency',
  );
  if (version !== undefined) checkVersion(current, version);
  return current;
}
function checkVersion(current: External, version: number) {
  if (current.mutationVersion !== version)
    throw new ConflictError(
      'External dependency changed. Refresh and try again.',
    );
}
// Lock order is work_items, external_dependencies, risks, as in Work Item writes, to avoid deadlocks.
async function lockWorkItemRows(tx: Tx, ids: string[]) {
  if (!ids.length) return;
  await tx
    .select({ id: w.id })
    .from(w)
    .where(inArray(w.id, ids))
    .orderBy(w.id)
    .for('update');
}
async function checkPi(tx: Tx, id: string, trainId: string) {
  const pi = requireRecord(
    await tx.select().from(pis).where(eq(pis.id, id)),
    'PI',
  );
  if (pi.trainId !== trainId)
    throw new ValidationError('Choose a PI in this ART.');
  requireActive(pi, 'PI');
}
async function checkLanding(
  tx: Tx,
  id: string,
  trainId: string,
  piId?: string,
) {
  const sprint = requireRecord(
    await tx.select().from(iterations).where(eq(iterations.id, id)),
    'Sprint',
  );
  if (piId && sprint.piId !== piId)
    throw new ValidationError('Choose a Sprint in this PI.');
  await checkPi(tx, sprint.piId, trainId);
  requireActive(sprint, 'Sprint');
}
async function checkTeam(tx: Tx, id: string, trainId: string, moving = false) {
  const team = requireRecord(
    await tx.select().from(teams).where(eq(teams.id, id)),
    'Team',
  );
  requireActive(team, 'Team');
  if (team.trainId !== trainId) {
    if (moving) throw new ConflictError('Tracker belongs to a different ART.');
    throw new ValidationError('Choose a Team in this ART.');
  }
}
async function consumers(
  tx: Tx,
  ids: string[],
  trainId: string,
  boardTeamId?: string | null,
  briefContext?: { teamId: string; piId: string },
) {
  if (!ids.length && !briefContext) return;
  const items = await tx
    .select({
      id: w.id,
      teamId: w.teamId,
      trainId: w.trainId,
      piId: w.piId,
      featurePiId: features.piId,
      isRemoved: w.isRemoved,
    })
    .from(w)
    .leftJoin(features, eq(w.featureId, features.id))
    .where(inArray(w.id, ids))
    .orderBy(w.id)
    .for('update', { of: w });
  if (
    briefContext &&
    !items.some((item) =>
      isWorkItemInTeamPi(item, briefContext.teamId, briefContext.piId),
    )
  ) {
    throw new ValidationError('Choose a work item in this Team and PI.');
  }
  for (const id of ids) {
    const item = requireRecord(
      items.filter((i) => i.id === id),
      'Work item',
    );
    if (item.isRemoved || item.trainId !== trainId)
      throw new ConflictError('Select a non-Removed item in this ART.');
    if (boardTeamId && item.teamId !== boardTeamId)
      throw new ValidationError('Select a work item on this Team.');
  }
}
async function linkedItems(tx: Tx, ids: string[]) {
  return (
    tx
      .select({
        externalDependencyId: links.externalDependencyId,
        id: w.id,
        workItemKey: w.workItemKey,
        title: w.title,
        trainId: w.trainId,
        teamId: w.teamId,
        teamName: teams.name,
        sprintId: w.sprintId,
        sprintName: iterations.name,
        featureKey: features.featureKey,
        featureName: features.name,
        featureColorToken: features.colorToken,
        isRemoved: w.isRemoved,
      })
      .from(links)
      .innerJoin(w, eq(links.workItemId, w.id))
      .innerJoin(teams, eq(w.teamId, teams.id))
      .leftJoin(features, eq(w.featureId, features.id))
      .leftJoin(iterations, eq(w.sprintId, iterations.id))
      .where(inArray(links.externalDependencyId, ids))
      // Shorter keys first, so WI-94 comes before WI-102.
      .orderBy(sql`length(${w.workItemKey})`, w.workItemKey)
  );
}
async function readRecords(
  tx: Tx,
  scope: ReturnType<typeof eq>,
  options: WorkItemOptions,
  workItemId?: string,
) {
  const { today } = await resolveOperatorToday(tx, options.tz, options);
  const records = await tx
    .select({ row: ext, landingSprintName: iterations.name })
    .from(ext)
    .leftJoin(iterations, eq(ext.landingSprintId, iterations.id))
    .where(scope)
    .orderBy(ext.title, ext.id);
  if (!records.length) return [];
  const ids = records.map((r) => r.row.id);
  const items = await linkedItems(tx, ids);
  const affected = await tx
    .select({
      targetId: riskLinks.targetId,
      id: risks.id,
      riskKey: risks.riskKey,
      title: risks.title,
    })
    .from(riskLinks)
    .innerJoin(risks, eq(riskLinks.riskId, risks.id))
    .where(
      and(
        eq(riskLinks.targetType, 'external_dependency'),
        inArray(riskLinks.targetId, ids),
      ),
    )
    .orderBy(risks.id);
  const risksById = new Map<
    string,
    Omit<(typeof affected)[number], 'targetId'>[]
  >();
  for (const { targetId, ...risk } of affected) {
    const group = risksById.get(targetId) ?? [];
    group.push(risk);
    risksById.set(targetId, group);
  }
  const groups = new Map<
    string,
    Omit<(typeof items)[number], 'externalDependencyId'>[]
  >();
  for (const { externalDependencyId, ...item } of items) {
    const group = groups.get(externalDependencyId) ?? [];
    group.push(item);
    groups.set(externalDependencyId, group);
  }
  return records.map(({ row, landingSprintName }) => {
    const linkedWorkItems = groups.get(row.id) ?? [];
    return {
      ...row,
      landingSprintName,
      calendarStatus: evaluateExternalCalendarStatus(row, today),
      linkedWorkItems,
      linkedRisks: risksById.get(row.id) ?? [],
      alreadyLinked: linkedWorkItems.some((i) => i.id === workItemId),
    };
  });
}
async function result(tx: Tx, id: string, options: WorkItemOptions) {
  return {
    externalDependency: requireRecord(
      await readRecords(tx, eq(ext.id, id), options),
      'External dependency',
    ),
  };
}
export async function listArtExternalDependencies(
  db: Db,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { q, trainId, tz, workItemId, direction } = validate(
    ListExternalDependenciesQuerySchema,
    input,
  );
  return db.transaction(
    async (tx) => {
      requireRecord(
        await tx
          .select({ id: trains.id })
          .from(trains)
          .where(eq(trains.id, trainId)),
        'ART',
      );
      const scope = and(
        eq(ext.trainId, trainId),
        direction ? eq(ext.direction, direction) : undefined,
        q
          ? or(
              sql`strpos(lower(${ext.title}),lower(${q}))>0`,
              sql`strpos(lower(${ext.provider}),lower(${q}))>0`,
              inArray(
                ext.id,
                tx
                  .select({ id: links.externalDependencyId })
                  .from(links)
                  .innerJoin(w, eq(w.id, links.workItemId))
                  .where(eq(w.workItemKey, q.toUpperCase())),
              ),
            )
          : undefined,
      )!;
      return {
        externalDependencies: await readRecords(
          tx,
          scope,
          { ...options, tz: tz ?? options.tz },
          workItemId,
        ),
      };
    },
    { accessMode: 'read only' },
  );
}
function log(
  tx: Tx,
  actor: string,
  e: External,
  workItemId: string,
  reason?: 'deleted' | 'unlinked',
) {
  return recordHistory(
    tx,
    workItemId,
    actor,
    reason ? 'external_dependency_unlinked' : 'external_dependency_linked',
    (reason ? 'Unlinked ' : 'Linked ') + e.title,
    {
      externalDependencyId: e.id,
      title: e.title,
      provider: e.provider,
      ...(reason ? { reason } : {}),
    },
  );
}
export async function createExternalDependency(
  db: Db,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const {
    workItemIds,
    boardTeamId,
    piId,
    landingSprintId,
    briefContext,
    ...fields
  } = validate(CreateExternalDependencySchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const { trainId } = fields;
    requireActive(
      requireRecord(
        await tx.select().from(trains).where(eq(trains.id, trainId)),
        'ART',
      ),
      'ART',
    );
    if (boardTeamId) await checkTeam(tx, boardTeamId, trainId);
    await consumers(tx, workItemIds, trainId, boardTeamId, briefContext);
    if (piId) await checkPi(tx, piId, trainId);
    let landing = landingSprintId ?? null;
    if (landing) await checkLanding(tx, landing, trainId);
    else if (fields.expectedDate)
      landing = (await readLandingCalendarInTx(tx, trainId))(
        fields.expectedDate,
      );
    else
      landing = await undatedLandingInTx(
        tx,
        trainId,
        fields.direction ?? 'predecessor',
        { workItemIds },
      );
    const [e] = await tx
      .insert(ext)
      .values({
        ...fields,
        landingSprintId: landing,
        landingSprintManual: landingSprintId != null,
        createdBy: actor,
        updatedBy: actor,
      })
      .returning();
    for (const workItemId of workItemIds) {
      await tx
        .insert(links)
        .values({ workItemId, externalDependencyId: e!.id, createdBy: actor });
      await log(tx, actor, e!, workItemId);
    }
    return result(tx, e!.id, options);
  });
}
function matchesIds(expected: string[], current: { id: string }[]) {
  const ids = new Set(expected);
  return (
    ids.size === current.length && current.every((item) => ids.has(item.id))
  );
}

const PREVIEW_CHANGED =
  'External dependency changed. Review affected work items again.';

async function confirmSwap(
  tx: Tx,
  e: External,
  version: number | undefined,
  expected: string[] | undefined,
) {
  const current = await linkedItems(tx, [e.id]);
  if (
    version !== e.mutationVersion ||
    !expected ||
    !matchesIds(expected, current)
  )
    throw new PreviewConflict(PREVIEW_CHANGED, {
      currentLinkedWorkItems: current,
    });
}

async function unlink(tx: Tx, e: External, ids: string[], actor: string) {
  const removed = await tx
    .delete(links)
    .where(
      and(eq(links.externalDependencyId, e.id), inArray(links.workItemId, ids)),
    )
    .returning();
  if (removed.length !== new Set(ids).size)
    throw new ConflictError(
      'A linked work item changed. Refresh and try again.',
    );
  for (const { workItemId } of removed)
    await log(tx, actor, e, workItemId, 'unlinked');
  await reconcileIrrelevantDependencyRiskLinksInTx(
    tx,
    [],
    [e.id],
    actor,
    'External dependency unlinked',
  );
}

// Fold the new landing into the same version as the edit or association change.
async function saveChange(
  tx: Tx,
  e: External,
  actor: string,
  fields: Partial<
    Pick<
      External,
      | 'title'
      | 'provider'
      | 'contact'
      | 'expectedDate'
      | 'direction'
      | 'status'
      | 'note'
    >
  >,
  linksChanged: boolean,
) {
  const direction = fields.direction ?? e.direction;
  const swapped = direction !== e.direction;
  const manual = fields.expectedDate === undefined && e.landingSprintManual;
  const date =
    fields.expectedDate === undefined ? e.expectedDate : fields.expectedDate;
  let landingSprintId = e.landingSprintId;
  if (fields.expectedDate)
    landingSprintId = (await readLandingCalendarInTx(tx, e.trainId))(
      fields.expectedDate,
    );
  else if (
    !manual &&
    !date &&
    (swapped || linksChanged || fields.expectedDate === null)
  )
    landingSprintId = await undatedLandingInTx(tx, e.trainId, direction, {
      externalId: e.id,
    });
  if (swapped || landingSprintId !== e.landingSprintId)
    await invalidateExternalDependencyBoardPlacementsInTx(tx, [e.id]);
  const status = swapped ? 'upcoming' : (fields.status ?? e.status);
  const mutationVersion = e.mutationVersion + 1;
  await tx
    .update(ext)
    .set({
      ...fields,
      status,
      landingSprintId,
      landingSprintManual: manual,
      lastArrivedAt:
        status === 'arrived' && e.status !== 'arrived' ? sql`now()` : undefined,
      mutationVersion,
      updatedBy: actor,
    })
    .where(eq(ext.id, e.id));
  return mutationVersion;
}
export async function updateExternalDependency(
  db: Db,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const {
    expectedMutationVersion,
    expectedLinkedWorkItemIds,
    unlinkWorkItemIds,
    ...fields
  } = validate(UpdateExternalDependencySchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockWorkItemRows(tx, unlinkWorkItemIds ?? []);
    const e = await lock(tx, id);
    // A stale version with a matching direction may mean another session already swapped.
    if (
      fields.direction &&
      (fields.direction !== e.direction ||
        expectedMutationVersion !== e.mutationVersion)
    )
      await confirmSwap(
        tx,
        e,
        expectedMutationVersion,
        expectedLinkedWorkItemIds,
      );
    else checkVersion(e, expectedMutationVersion);
    if (
      fields.status === 'arrived' &&
      (e.direction === 'successor' || fields.direction === 'successor')
    )
      throw new ConflictError('Outgoing dependencies cannot arrive.');
    if (unlinkWorkItemIds) await unlink(tx, e, unlinkWorkItemIds, actor);
    await saveChange(tx, e, actor, fields, !!unlinkWorkItemIds);
    return result(tx, id, options);
  });
}
export async function linkExternalDependency(
  db: Db,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const {
    workItemId,
    briefContext,
    flipDirectionConfirmed,
    expectedMutationVersion,
    expectedLinkedWorkItemIds,
  } = validate(LinkExternalDependencySchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockWorkItemRows(tx, [workItemId]);
    const e = await lock(tx, id);
    if (flipDirectionConfirmed)
      await confirmSwap(
        tx,
        e,
        expectedMutationVersion,
        expectedLinkedWorkItemIds,
      );
    else if (expectedMutationVersion !== undefined)
      checkVersion(e, expectedMutationVersion);
    await consumers(tx, [workItemId], e.trainId, undefined, briefContext);
    const inserted = await tx
      .insert(links)
      .values({ workItemId, externalDependencyId: id, createdBy: actor })
      .onConflictDoNothing()
      .returning();
    if (!inserted.length)
      throw new ConflictError('This work item is already linked.');
    const direction = flipDirectionConfirmed
      ? e.direction === 'successor'
        ? 'predecessor'
        : 'successor'
      : e.direction;
    await saveChange(tx, e, actor, { direction }, true);
    await log(tx, actor, e, workItemId);
    return result(tx, id, options);
  });
}
export async function unlinkExternalDependency(
  db: Db,
  id: string,
  workItemId: string,
) {
  return workItemWrite(db, async (tx, actor) => {
    await lockWorkItemRows(tx, [workItemId]);
    const e = await lock(tx, id);
    requireRecord(
      await tx
        .select()
        .from(links)
        .where(
          and(
            eq(links.externalDependencyId, id),
            eq(links.workItemId, workItemId),
          ),
        ),
      'Link',
    );
    await unlink(tx, e, [workItemId], actor);
    const mutationVersion = await saveChange(tx, e, actor, {}, true);
    return {
      externalDependencyId: id,
      workItemId,
      remainingLinkCount: await tx.$count(
        links,
        eq(links.externalDependencyId, id),
      ),
      mutationVersion,
    };
  });
}
export async function moveExternalDependencySprint(
  db: Db,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(MoveExternalDependencySprintSchema, input);
  const { teamId, piId, targetIterationId, xPx, yPx, expectedMutationVersion } =
    data;
  return workItemWrite(db, async (tx, actor) => {
    const e = await lock(tx, id, expectedMutationVersion);
    await checkTeam(tx, teamId, e.trainId, true);
    await checkPi(tx, piId, e.trainId);
    const snapshot = await readBoardInTx(tx, { teamId, piId }, options);
    if (!snapshot.board.externalTrackers.some((t) => t.id === id))
      throw new ConflictError(
        'This tracker is no longer on this Team PI board.',
      );
    await checkLanding(tx, targetIterationId, e.trainId, piId);
    const boardInstanceId = await materializeBoard(tx, snapshot, actor);
    const mutationVersion = expectedMutationVersion + 1;
    await tx
      .update(ext)
      .set({
        landingSprintId: targetIterationId,
        landingSprintManual: true,
        mutationVersion,
        updatedBy: actor,
      })
      .where(eq(ext.id, id));
    const placement = { visualLaneKey: EXTERNAL_DEPENDENCIES_LANE, xPx, yPx };
    await upsertBoardPlacement(
      tx,
      {
        ...placement,
        boardInstanceId,
        subjectType: 'external_dependency',
        subjectId: id,
      },
      actor,
    );
    await invalidateExternalDependencyBoardPlacementsInTx(
      tx,
      [id],
      boardInstanceId,
    );
    return {
      externalDependency: {
        id,
        landingSprintId: targetIterationId,
        mutationVersion,
      },
      placement,
    };
  });
}
export async function deleteExternalDependency(
  db: Db,
  id: string,
  input: unknown,
) {
  const {
    expectedMutationVersion,
    expectedLinkedWorkItemIds,
    expectedLinkedRiskIds,
  } = validate(DeleteExternalDependencySchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockWorkItemRows(tx, expectedLinkedWorkItemIds);
    const e = await lock(tx, id);
    const currentLinkedWorkItems = await linkedItems(tx, [id]);
    const currentLinkedRisks = await listRisksLinkedToTargetInTx(
      tx,
      'external_dependency',
      id,
    );
    if (
      expectedMutationVersion !== e.mutationVersion ||
      !matchesIds(expectedLinkedWorkItemIds, currentLinkedWorkItems) ||
      !matchesIds(expectedLinkedRiskIds, currentLinkedRisks)
    ) {
      throw new PreviewConflict(PREVIEW_CHANGED, {
        currentLinkedWorkItems,
        currentLinkedRisks,
      });
    }
    await reconcileRiskLinksForTargetsInTx(
      tx,
      'external_dependency',
      [id],
      actor,
      'External dependency deleted',
    );
    for (const item of currentLinkedWorkItems)
      await log(tx, actor, e, item.id, 'deleted');
    await invalidateExternalDependencyBoardPlacementsInTx(tx, [id]);
    await tx.delete(ext).where(eq(ext.id, id));
    return {
      deletedId: id,
      unlinkedWorkItemIds: currentLinkedWorkItems.map((i) => i.id),
    };
  });
}
