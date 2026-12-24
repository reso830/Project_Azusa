import { and, eq, inArray, sql } from 'drizzle-orm';
import type { PgliteDatabase as Db } from 'drizzle-orm/pglite';
import {
  workItems as w,
  externalDependencies as ext,
  workItemExternalDependencies as links,
  iterations,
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
  deriveInitialLandingSprintId,
  evaluateExternalCalendarStatus,
} from '@/domain/dependencies';
import { EXTERNAL_DEPENDENCIES_LANE } from '@/domain/pi-board';
import {
  ConflictError,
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
import { bumpExternal } from './dependency-service';

type External = typeof ext.$inferSelect;
async function lock(tx: Tx, id: string, version?: number) {
  const current = requireRecord(
    await tx.select().from(ext).where(eq(ext.id, id)).for('update'),
    'External dependency',
  );
  if (version !== undefined && current.mutationVersion !== version)
    throw new ConflictError(
      'External dependency changed. Refresh and try again.',
    );
  return current;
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
) {
  if (!ids.length) return [];
  const items = await tx
    .select({
      id: w.id,
      teamId: w.teamId,
      trainId: w.trainId,
      piId: w.piId,
      isRemoved: w.isRemoved,
    })
    .from(w)
    .where(inArray(w.id, ids))
    .orderBy(w.id)
    .for('update');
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
  return items;
}
async function linkedItems(tx: Tx, ids: string[]) {
  return tx
    .select({
      externalDependencyId: links.externalDependencyId,
      id: w.id,
      workItemKey: w.workItemKey,
      title: w.title,
      teamId: w.teamId,
      teamName: teams.name,
      sprintName: iterations.name,
      isRemoved: w.isRemoved,
    })
    .from(links)
    .innerJoin(w, eq(links.workItemId, w.id))
    .innerJoin(teams, eq(w.teamId, teams.id))
    .leftJoin(iterations, eq(w.sprintId, iterations.id))
    .where(inArray(links.externalDependencyId, ids))
    .orderBy(w.workItemKey);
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
  const items = await linkedItems(
    tx,
    records.map((r) => r.row.id),
  );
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
  const { q, trainId, tz, workItemId } = validate(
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
        q
          ? sql`(strpos(lower(${ext.title}),lower(${q}))>0 or strpos(lower(${ext.provider}),lower(${q}))>0)`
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
  const { workItemIds, boardTeamId, piId, landingSprintId, ...fields } =
    validate(CreateExternalDependencySchema, input);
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
    const items = await consumers(tx, workItemIds, trainId, boardTeamId);
    const targetPi = piId ?? items.find((i) => i.id === workItemIds[0])?.piId;
    if (piId) await checkPi(tx, piId, trainId);
    let landing = landingSprintId ?? null;
    if (landing) await checkLanding(tx, landing, trainId);
    else if (targetPi && fields.expectedDate) {
      const sprints = await tx
        .select()
        .from(iterations)
        .innerJoin(pis, eq(iterations.piId, pis.id))
        .where(
          and(
            eq(pis.id, targetPi),
            eq(pis.trainId, trainId),
            eq(pis.recordStatus, 'active'),
            eq(iterations.recordStatus, 'active'),
          ),
        );
      landing = deriveInitialLandingSprintId(
        fields.expectedDate,
        sprints.map((s) => s.iterations),
      );
    }
    const [e] = await tx
      .insert(ext)
      .values({
        ...fields,
        landingSprintId: landing,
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
export async function updateExternalDependency(
  db: Db,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { expectedMutationVersion, ...fields } = validate(
    UpdateExternalDependencySchema,
    input,
  );
  return workItemWrite(db, async (tx, actor) => {
    const e = await lock(tx, id, expectedMutationVersion);
    if (
      fields.landingSprintId !== undefined &&
      fields.landingSprintId !== e.landingSprintId
    ) {
      if (fields.landingSprintId)
        await checkLanding(tx, fields.landingSprintId, e.trainId);
      await invalidateExternalDependencyBoardPlacementsInTx(tx, [id]);
    }
    await tx
      .update(ext)
      .set({
        ...fields,
        mutationVersion: expectedMutationVersion + 1,
        updatedBy: actor,
      })
      .where(eq(ext.id, id));
    return result(tx, id, options);
  });
}
export async function linkExternalDependency(
  db: Db,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { workItemId } = validate(LinkExternalDependencySchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const e = await lock(tx, id);
    await consumers(tx, [workItemId], e.trainId);
    const inserted = await tx
      .insert(links)
      .values({ workItemId, externalDependencyId: id, createdBy: actor })
      .onConflictDoNothing()
      .returning();
    if (!inserted.length)
      throw new ConflictError('This work item is already linked.');
    await bumpExternal(tx, id, actor);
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
    const e = await lock(tx, id);
    requireRecord(
      await tx
        .delete(links)
        .where(
          and(
            eq(links.externalDependencyId, id),
            eq(links.workItemId, workItemId),
          ),
        )
        .returning(),
      'Link',
    );
    const { mutationVersion } = await bumpExternal(tx, id, actor);
    await log(tx, actor, e, workItemId, 'unlinked');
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
class ConfirmationConflict extends ConflictError {
  constructor(
    readonly currentLinkedWorkItems: Awaited<ReturnType<typeof linkedItems>>,
  ) {
    super('External dependency changed. Review affected work items again.');
  }
  override toJSON() {
    return {
      ...super.toJSON(),
      currentLinkedWorkItems: this.currentLinkedWorkItems,
    };
  }
}
export async function deleteExternalDependency(
  db: Db,
  id: string,
  input: unknown,
) {
  const { expectedMutationVersion, expectedLinkedWorkItemIds } = validate(
    DeleteExternalDependencySchema,
    input,
  );
  return workItemWrite(db, async (tx, actor) => {
    const e = await lock(tx, id);
    const currentLinkedWorkItems = await linkedItems(tx, [id]);
    const expected = new Set(expectedLinkedWorkItemIds);
    if (
      expectedMutationVersion !== e.mutationVersion ||
      expected.size !== currentLinkedWorkItems.length ||
      currentLinkedWorkItems.some((i) => !expected.has(i.id))
    ) {
      throw new ConfirmationConflict(currentLinkedWorkItems);
    }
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
