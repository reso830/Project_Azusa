import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import {
  externalDependencies as ext,
  iterations,
  pis,
  workItemExternalDependencies as links,
  workItems,
} from '@/persistence/schema';
import {
  deriveLandingSprintIdAcrossArt,
  deriveUndatedLandingSprintId,
} from '@/domain/dependencies/timing';
import type { OrganizationTransaction as Tx } from '../organization/errors';
import { invalidateExternalDependencyBoardPlacementsInTx } from '../pi-board/placement-store';

type External = typeof ext.$inferSelect;

export async function linkedExternalIdsInTx(tx: Tx, workItemId: string) {
  const rows = await tx
    .select({ id: links.externalDependencyId })
    .from(links)
    .where(eq(links.workItemId, workItemId));
  return rows.map((row) => row.id);
}

export async function readLandingCalendarInTx(tx: Tx, trainId: string) {
  const sprints = await tx
    .select({
      id: iterations.id,
      piId: iterations.piId,
      startDate: iterations.startDate,
      endDate: iterations.endDate,
      status: iterations.recordStatus,
      piStatus: pis.recordStatus,
    })
    .from(iterations)
    .innerJoin(pis, eq(iterations.piId, pis.id))
    .where(eq(pis.trainId, trainId));
  const active = sprints.filter(
    (s) => s.status === 'active' && s.piStatus === 'active',
  );
  const archived = sprints.filter((s) => s.status === 'archived');
  return (date: string) =>
    deriveLandingSprintIdAcrossArt(date, active, archived);
}

export async function undatedLandingInTx(
  tx: Tx,
  trainId: string,
  direction: External['direction'],
  source:
    | { workItemIds: string[] }
    | { externalId: string; excludeWorkItemId?: string },
) {
  if ('workItemIds' in source && !source.workItemIds.length) return null;
  const items = await tx
    .select({
      isRemoved: workItems.isRemoved,
      sprint: {
        iterationId: iterations.id,
        canonicalStartDate: iterations.startDate,
      },
    })
    .from(workItems)
    .innerJoin(iterations, eq(workItems.sprintId, iterations.id))
    .innerJoin(pis, eq(iterations.piId, pis.id))
    .where(
      and(
        eq(workItems.trainId, trainId),
        eq(pis.trainId, trainId),
        eq(iterations.recordStatus, 'active'),
        eq(pis.recordStatus, 'active'),
        'workItemIds' in source
          ? inArray(workItems.id, source.workItemIds)
          : inArray(
              workItems.id,
              tx
                .select({ id: links.workItemId })
                .from(links)
                .where(
                  and(
                    eq(links.externalDependencyId, source.externalId),
                    source.excludeWorkItemId
                      ? ne(links.workItemId, source.excludeWorkItemId)
                      : undefined,
                  ),
                ),
            ),
      ),
    );
  return deriveUndatedLandingSprintId(direction, items);
}

async function applyLanding(
  tx: Tx,
  row: External,
  landingSprintId: string | null,
  actor: string,
) {
  if (row.landingSprintId === landingSprintId) return;
  await tx
    .update(ext)
    .set({
      landingSprintId,
      mutationVersion: sql`${ext.mutationVersion} + 1`,
      updatedBy: actor,
    })
    .where(eq(ext.id, row.id));
  await invalidateExternalDependencyBoardPlacementsInTx(tx, [row.id]);
}

export async function reconcileUndatedExternalLandingSprintsInTx(
  tx: Tx,
  externalIds: readonly string[],
  actor: string,
  excludeWorkItemId?: string,
) {
  if (!externalIds.length) return;
  const rows = await tx
    .select()
    .from(ext)
    .where(
      and(
        inArray(ext.id, externalIds),
        isNull(ext.expectedDate),
        eq(ext.landingSprintManual, false),
      ),
    )
    .orderBy(ext.id)
    .for('update');
  for (const row of rows) {
    const landing = await undatedLandingInTx(tx, row.trainId, row.direction, {
      externalId: row.id,
      excludeWorkItemId,
    });
    await applyLanding(tx, row, landing, actor);
  }
}

export async function reconcileDatedExternalLandingSprintsForArtInTx(
  tx: Tx,
  trainId: string,
  actor: string,
) {
  const rows = await tx
    .select()
    .from(ext)
    .where(
      and(
        eq(ext.trainId, trainId),
        isNotNull(ext.expectedDate),
        eq(ext.landingSprintManual, false),
      ),
    )
    .orderBy(ext.id)
    .for('update');
  if (!rows.length) return;
  const derive = await readLandingCalendarInTx(tx, trainId);
  for (const row of rows)
    await applyLanding(tx, row, derive(row.expectedDate!), actor);
}
