import { and, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import { externalDependencies } from '@/persistence/schema/dependencies';
import {
  boardInstances,
  boardLaneLayouts,
  boardPlacements,
  buffers,
} from '@/persistence/schema/pi-board';
import {
  ConflictError,
  type OrganizationTransaction as Tx,
} from '../organization/errors';

type BoardScope = Pick<
  typeof boardInstances.$inferInsert,
  'viewType' | 'trainId' | 'piId'
> & { teamId: string };
type Placement = Pick<
  typeof boardPlacements.$inferInsert,
  | 'boardInstanceId'
  | 'subjectType'
  | 'subjectId'
  | 'visualLaneKey'
  | 'xPx'
  | 'yPx'
>;
type Lane = Pick<
  typeof boardLaneLayouts.$inferInsert,
  'boardInstanceId' | 'laneKey' | 'heightPx'
>;

export async function getOrCreateBoardInstance(
  tx: Tx,
  scope: BoardScope,
  actor: string,
) {
  const { viewType, teamId, piId } = scope;
  const find = async () =>
    (
      await tx
        .select()
        .from(boardInstances)
        .where(
          and(
            eq(boardInstances.viewType, viewType),
            eq(boardInstances.teamId, teamId),
            eq(boardInstances.piId, piId),
          ),
        )
    )[0];
  const existing = await find();
  if (existing) return existing;
  const [created] = await tx
    .insert(boardInstances)
    .values({ ...scope, createdBy: actor, updatedBy: actor })
    .onConflictDoNothing()
    .returning();
  const board = created ?? (await find());
  if (!board)
    throw new ConflictError(
      'Board changed during creation. Refresh and try again.',
    );
  return board;
}

const placementKey = [
  boardPlacements.boardInstanceId,
  boardPlacements.subjectType,
  boardPlacements.subjectId,
];

export async function materializeUnplacedBoardSubjectsInTx(
  tx: Tx,
  boardInstanceId: string,
  unplacedPlacements: readonly Omit<Placement, 'boardInstanceId'>[],
  actor: string,
) {
  if (!unplacedPlacements.length) return;
  // Never overwrite a placement saved by another operation since the board read.
  await tx
    .insert(boardPlacements)
    .values(
      unplacedPlacements.map((p) => ({
        ...p,
        boardInstanceId,
        createdBy: actor,
        updatedBy: actor,
      })),
    )
    .onConflictDoNothing({ target: placementKey });
}

export async function upsertBoardPlacement(
  tx: Tx,
  placement: Placement,
  actor: string,
) {
  const { visualLaneKey, xPx, yPx } = placement;
  const [row] = await tx
    .insert(boardPlacements)
    .values({ ...placement, createdBy: actor, updatedBy: actor })
    .onConflictDoUpdate({
      target: placementKey,
      set: { visualLaneKey, xPx, yPx, updatedBy: actor, updatedAt: sql`now()` },
    })
    .returning();
  return row!;
}

export async function upsertLaneLayout(tx: Tx, lane: Lane, actor: string) {
  const [row] = await tx
    .insert(boardLaneLayouts)
    .values({ ...lane, createdBy: actor, updatedBy: actor })
    .onConflictDoUpdate({
      target: [boardLaneLayouts.boardInstanceId, boardLaneLayouts.laneKey],
      set: { heightPx: lane.heightPx, updatedBy: actor, updatedAt: sql`now()` },
    })
    .returning();
  return row!;
}

async function invalidate(
  tx: Tx,
  subjectTypes: Placement['subjectType'][],
  ids: readonly string[],
  excludeBoardInstanceId?: string,
) {
  if (!ids.length) return;
  await tx
    .delete(boardPlacements)
    .where(
      and(
        inArray(boardPlacements.subjectType, subjectTypes),
        inArray(boardPlacements.subjectId, [...ids]),
        excludeBoardInstanceId === undefined
          ? undefined
          : ne(boardPlacements.boardInstanceId, excludeBoardInstanceId),
      ),
    );
}
export const invalidateWorkItemBoardPlacementsInTx = (
  tx: Tx,
  ids: readonly string[],
) => invalidate(tx, ['work_item', 'cross_team_mirror'], ids);
export const invalidateExternalDependencyBoardPlacementsInTx = (
  tx: Tx,
  ids: readonly string[],
  excludeBoardInstanceId?: string,
) => invalidate(tx, ['external_dependency'], ids, excludeBoardInstanceId);
export const invalidateFeatureBoardPlacementsInTx = (
  tx: Tx,
  ids: readonly string[],
) => invalidate(tx, ['feature'], ids);
export const invalidateBufferBoardPlacementsInTx = (
  tx: Tx,
  ids: readonly string[],
) => invalidate(tx, ['buffer'], ids);

export async function cleanupProjectBoardLayoutsInTx(
  tx: Tx,
  projectId: string,
) {
  await tx
    .delete(boardPlacements)
    .where(eq(boardPlacements.visualLaneKey, projectId));
  await tx
    .delete(boardLaneLayouts)
    .where(eq(boardLaneLayouts.laneKey, projectId));
}

export async function guardExternalDependencyReferences(
  tx: Tx,
  scope: SQL,
  entity: 'ART' | 'Sprint',
) {
  const count = await tx.$count(externalDependencies, scope);
  if (count)
    throw new ConflictError(
      `This ${entity} is referenced by ${count} external dependenc${count === 1 ? 'y' : 'ies'}.`,
    );
}

export async function guardBufferReferences(
  tx: Tx,
  scope: SQL,
  entity: string,
) {
  const count = await tx.$count(buffers, scope);
  if (count)
    throw new ConflictError(
      `This ${entity} ${entity === 'Member' ? 'holds' : 'is referenced by'} ${count} Buffer${count === 1 ? '' : 's'}.`,
    );
}
