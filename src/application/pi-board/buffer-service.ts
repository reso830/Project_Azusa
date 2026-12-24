import { and, eq } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  buffers,
  categories,
  iterations,
  members,
  memberTeamAssignments,
  teams,
  pis,
  trains,
} from '@/persistence/schema';
import {
  CreateBufferSchema,
  UpdateBufferSchema,
  DeleteBufferQuerySchema,
  MoveBufferSprintSchema,
  classifyBoardGeometryX,
  isBufferEligibleLane,
  toBoardX,
} from '@/domain/pi-board';
import { IdPathSchema } from '@/domain/organization/schemas';
import {
  ConflictError,
  ValidationError,
  requireRecord,
  requireActive,
  validate,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import { assignmentAt } from '../organization/organization-service';
import {
  assertSprintMutableForBacklog,
  resolveOperatorToday,
  validateSprintAssignment,
} from '../backlog/sprint-change';
import {
  workItemWrite,
  type WorkItemOptions,
} from '../work-items/work-item-store';
import {
  materializeBoard,
  readBoardInTx,
  requireLane,
} from './pi-board-service';
import {
  invalidateBufferBoardPlacementsInTx,
  upsertBoardPlacement,
} from './placement-store';

async function lockBuffer(tx: Tx, id: string, version: number) {
  validate(IdPathSchema, { id });
  const current = requireRecord(
    await tx.select().from(buffers).where(eq(buffers.id, id)).for('update'),
    'Buffer',
  );
  if (current.mutationVersion !== version || current.status !== 'reserved')
    throw new ConflictError(
      'Buffer changed or was released. Refresh the board.',
    );
  return current;
}

async function context(
  tx: Tx,
  teamId: string,
  iterationId: string,
  options: WorkItemOptions,
) {
  const { team, train } = requireRecord(
    await tx
      .select({ team: teams, train: trains })
      .from(teams)
      .innerJoin(trains, eq(trains.id, teams.trainId))
      .where(eq(teams.id, teamId)),
    'Team',
  );
  const { pi, sprint } = requireRecord(
    await tx
      .select({ pi: pis, sprint: iterations })
      .from(iterations)
      .innerJoin(pis, eq(pis.id, iterations.piId))
      .where(eq(iterations.id, iterationId)),
    'Sprint',
  );
  if (pi.trainId !== team.trainId)
    throw new ConflictError('Team and PI must belong to the same ART.');
  requireActive(team, 'Team');
  requireActive(train, 'ART');
  requireActive(pi, 'PI');
  requireActive(sprint, 'Sprint');
  await assertSprintMutableForBacklog(tx, teamId, iterationId, options);
  return {
    trainId: team.trainId,
    teamId,
    piId: pi.id,
    ...(await resolveOperatorToday(tx, options.tz, options)),
  };
}

async function validateReferences(
  tx: Tx,
  scope: Awaited<ReturnType<typeof context>>,
  data: { categoryId?: string; holderMemberId?: string | null },
  previous?: typeof buffers.$inferSelect,
) {
  if (data.categoryId && data.categoryId !== previous?.categoryId) {
    const category = requireRecord(
      await tx
        .select()
        .from(categories)
        .where(eq(categories.id, data.categoryId)),
      'Category',
    );
    requireActive(category, 'Category');
    if (category.trainId !== scope.trainId || category.kind !== 'development')
      throw new ValidationError('Choose a development category in this ART.');
  }
  if (data.holderMemberId && data.holderMemberId !== previous?.holderMemberId) {
    const member = requireRecord(
      await tx
        .select()
        .from(members)
        .where(eq(members.id, data.holderMemberId)),
      'Member',
    );
    requireActive(member, 'Member');
    if (
      !(await tx.$count(
        memberTeamAssignments,
        and(
          eq(memberTeamAssignments.memberId, member.id),
          eq(memberTeamAssignments.teamId, scope.teamId),
          assignmentAt(scope.today),
        ),
      ))
    )
      throw new ConflictError('Choose an active Member on this Team.');
  }
}

export async function createBuffer(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { piId, visualLaneKey, ...data } = validate(CreateBufferSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const scope = await context(tx, data.teamId, data.iterationId, options);
    if (scope.piId !== piId)
      throw new ValidationError('Sprint must belong to the selected PI.');
    await validateSprintAssignment(tx, scope, data.iterationId, {
      ...options,
      today: scope.today,
    });
    await validateReferences(tx, scope, data);
    const buffer = requireRecord(
      await tx
        .insert(buffers)
        .values({
          ...data,
          trainId: scope.trainId,
          createdBy: actor,
          updatedBy: actor,
        })
        .returning(),
      'Buffer',
    );
    if (!visualLaneKey) return { buffer, placement: null };
    const snapshot = await readBoardInTx(
      tx,
      scope,
      { ...options, today: scope.today },
      { bufferId: buffer.id, laneKey: visualLaneKey },
    );
    const { board } = snapshot;
    if (!isBufferEligibleLane(requireLane(board, visualLaneKey)))
      throw new ValidationError('Choose a Buffer lane.');
    const card = requireRecord(
      board.buffers.filter((c) => c.id === buffer.id),
      'Buffer',
    );
    const boardInstanceId = await materializeBoard(tx, snapshot, actor);
    return {
      buffer,
      placement: {
        boardInstanceId,
        visualLaneKey,
        xPx: card.placement.xPx,
        yPx: card.placement.yPx,
      },
    };
  });
}
export async function updateBuffer(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { expectedMutationVersion, ...patch } = validate(
    UpdateBufferSchema,
    input,
  );
  return workItemWrite(db, async (tx, actor) => {
    const current = await lockBuffer(tx, id, expectedMutationVersion);
    const scope = await context(
      tx,
      current.teamId,
      current.iterationId,
      options,
    );
    await validateReferences(tx, scope, patch, current);
    const buffer = requireRecord(
      await tx
        .update(buffers)
        .set({
          ...patch,
          mutationVersion: expectedMutationVersion + 1,
          updatedBy: actor,
        })
        .where(eq(buffers.id, id))
        .returning(),
      'Buffer',
    );
    return { buffer };
  });
}
export async function moveBufferSprint(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(MoveBufferSprintSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const current = await lockBuffer(tx, id, data.expectedMutationVersion);
    const { teamId, piId, targetIterationId, visualLaneKey, xPx, yPx } = data;
    const scope = await context(
      tx,
      current.teamId,
      current.iterationId,
      options,
    );
    if (
      teamId !== current.teamId ||
      scope.piId !== piId ||
      current.iterationId === targetIterationId
    )
      throw new ConflictError('Choose another Sprint on the same board.');
    const snapshot = await readBoardInTx(tx, data, {
      ...options,
      today: scope.today,
    });
    const { board } = snapshot;
    if (!isBufferEligibleLane(requireLane(board, visualLaneKey)))
      throw new ValidationError('Choose a Buffer lane.');
    const index = board.sprints.findIndex(
      (s) => s.iterationId === targetIterationId,
    );
    if (
      index < 0 ||
      classifyBoardGeometryX(
        toBoardX(index, xPx),
        board.sprints.length,
        'buffer',
      )?.sprintIndex !== index
    )
      throw new ValidationError(
        'Buffer placement must match its destination Sprint.',
      );
    if (board.sprints[index]!.isEnded || board.sprints[index]!.isStarted)
      throw new ConflictError('Choose a Sprint that has not started or ended.');
    const boardInstanceId = await materializeBoard(tx, snapshot, actor);
    const buffer = requireRecord(
      await tx
        .update(buffers)
        .set({
          iterationId: targetIterationId,
          mutationVersion: current.mutationVersion + 1,
          updatedBy: actor,
        })
        .where(eq(buffers.id, id))
        .returning(),
      'Buffer',
    );
    const placement = { visualLaneKey, xPx, yPx };
    await upsertBoardPlacement(
      tx,
      { ...placement, boardInstanceId, subjectType: 'buffer', subjectId: id },
      actor,
    );
    return { buffer, placement };
  });
}
export async function deleteBuffer(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { expectedMutationVersion } = validate(DeleteBufferQuerySchema, input);
  return workItemWrite(db, async (tx) => {
    const current = await lockBuffer(tx, id, expectedMutationVersion);
    await context(tx, current.teamId, current.iterationId, options);
    if (await options.hasCommitmentHistory?.(tx, id))
      throw new ConflictError('This Buffer has commitment history.');
    await invalidateBufferBoardPlacementsInTx(tx, [id]);
    await tx.delete(buffers).where(eq(buffers.id, id));
    return { deletedId: id };
  });
}
