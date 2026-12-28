import {
  guardBufferReferences,
  guardExternalDependencyReferences,
} from '../pi-board/placement-store';
import { externalDependencies } from '@/persistence/schema/dependencies';
import { buffers } from '@/persistence/schema/pi-board';
import { and, asc, eq, exists, isNull, or } from 'drizzle-orm';
import { guardPiBriefReferences } from '../pi-brief/brief-guards';
import {
  reconcileDatedExternalLandingSprintsForArtInTx,
  reconcileUndatedExternalLandingSprintsInTx,
} from '../dependencies/external-placement-reconcile';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '../../domain/audit/actor';
import {
  copyDevelopmentDefaults,
  deleteDependentConfiguration,
} from '../categories/category-service';
import {
  computeTeamIterationSchedule,
  validateIterationInPi,
  validatePiContainsIterations,
  validatePiNoOverlap,
} from '../../domain/organization/cadence';
import {
  CreateIterationSchema,
  CreatePiSchema,
  IdPathSchema,
  UpdateIterationSchema,
  UpdatePiSchema,
} from '../../domain/organization/schemas';
import {
  features,
  iterations,
  overheadDeductions,
  pis,
  sprintCeremonies,
  teamPiVelocityOverrides,
  teams,
  trains,
  workItems,
} from '../../persistence/schema';
import { guardWorkItemReferences } from '../work-items/work-item-store';
import {
  ConflictError,
  type OrganizationOptions,
  type OrganizationTransaction,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  writeOrganization,
} from './errors';

type Pi = typeof pis.$inferSelect;
type Iteration = typeof iterations.$inferSelect;

async function reconcileCadence(
  tx: OrganizationTransaction,
  trainId: string,
  actor: string,
) {
  await reconcileDatedExternalLandingSprintsForArtInTx(tx, trainId, actor);
  const rows = await tx
    .select({ id: externalDependencies.id })
    .from(externalDependencies)
    .where(
      and(
        eq(externalDependencies.trainId, trainId),
        isNull(externalDependencies.expectedDate),
        eq(externalDependencies.landingSprintManual, false),
      ),
    );
  await reconcileUndatedExternalLandingSprintsInTx(
    tx,
    rows.map((row) => row.id),
    actor,
  );
}

async function getPi(db: PgliteDatabase, id: string) {
  return requireRecord(await db.select().from(pis).where(eq(pis.id, id)), 'PI');
}

async function getIterations(
  db: PgliteDatabase,
  piId: string,
  includeArchived = false,
) {
  return db
    .select()
    .from(iterations)
    .where(
      and(
        eq(iterations.piId, piId),
        includeArchived ? undefined : eq(iterations.recordStatus, 'active'),
      ),
    )
    .orderBy(asc(iterations.startDate), asc(iterations.id));
}

export async function listPis(
  db: PgliteDatabase,
  filters: { trainId?: string; includeArchived?: boolean } = {},
) {
  const rows = await db
    .select({
      pi: pis,
      iteration: iterations,
      hasPlannedWork: or(
        exists(
          db
            .select({ id: overheadDeductions.id })
            .from(overheadDeductions)
            .where(eq(overheadDeductions.iterationId, iterations.id)),
        ),
        exists(
          db
            .select({ id: sprintCeremonies.id })
            .from(sprintCeremonies)
            .where(eq(sprintCeremonies.iterationId, iterations.id)),
        ),
      )!,
    })
    .from(pis)
    .leftJoin(
      iterations,
      and(
        eq(iterations.piId, pis.id),
        filters.includeArchived
          ? undefined
          : eq(iterations.recordStatus, 'active'),
      ),
    )
    .where(
      and(
        filters.trainId ? eq(pis.trainId, filters.trainId) : undefined,
        filters.includeArchived ? undefined : eq(pis.recordStatus, 'active'),
      ),
    )
    .orderBy(
      asc(pis.startDate),
      asc(pis.id),
      asc(iterations.startDate),
      asc(iterations.id),
    );
  const result = new Map<
    string,
    Pi & { iterations: (Iteration & { hasPlannedWork: boolean })[] }
  >();
  for (const { pi, iteration, hasPlannedWork } of rows) {
    const entry = result.get(pi.id) ?? { ...pi, iterations: [] };
    if (iteration)
      entry.iterations.push({
        ...iteration,
        hasPlannedWork: Boolean(hasPlannedWork),
      });
    result.set(pi.id, entry);
  }
  return [...result.values()];
}

async function validatePi(
  db: PgliteDatabase,
  candidate: Pick<Pi, 'startDate' | 'endDate' | 'trainId'> & {
    id?: string;
    recordStatus: Pi['recordStatus'];
  },
) {
  const siblings =
    candidate.recordStatus === 'active'
      ? await db
          .select()
          .from(pis)
          .where(
            and(
              eq(pis.trainId, candidate.trainId),
              eq(pis.recordStatus, 'active'),
            ),
          )
      : [];
  const issue = validatePiNoOverlap(candidate, siblings);
  if (issue?.reason === 'date-order')
    throw new ValidationError(
      'PI end date must be on or after its start date.',
    );
  if (issue?.reason === 'overlap') {
    const { id, name } = issue.conflictingRecord;
    throw new ConflictError(`PI dates overlap “${name}” in this ART.`, [
      { id, name },
    ]);
  }
}

export async function createPi(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const data = validate(CreatePiSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      requireActive(
        requireRecord(
          await tx.select().from(trains).where(eq(trains.id, data.trainId)),
          'ART',
        ),
        'ART',
      );
      await validatePi(tx, { ...data, recordStatus: 'active' });
      const pi = requireRecord(
        await tx
          .insert(pis)
          .values({ ...data, createdBy: actor, updatedBy: actor })
          .returning(),
        'PI',
      );
      await copyDevelopmentDefaults(tx, { piId: pi.id }, actor);
      return pi;
    },
    'A PI with this name already exists in this ART.',
  );
}

export async function updatePi(
  db: PgliteDatabase,
  piId: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: piId });
  const data = validate(UpdatePiSchema, input);
  return writeOrganization(
    db,
    async (tx) => {
      const pi = await getPi(tx, id);
      const candidate = { ...pi, ...data };
      if (
        candidate.recordStatus === 'active' &&
        pi.recordStatus === 'archived'
      ) {
        requireActive(
          requireRecord(
            await tx.select().from(trains).where(eq(trains.id, pi.trainId)),
            'ART',
          ),
          'ART',
        );
      }
      await validatePi(tx, candidate);
      const issue = validatePiContainsIterations(
        candidate,
        await getIterations(tx, id, true),
      );
      if (issue?.reason === 'outside-pi') {
        const { id, name } = issue.conflictingRecord;
        throw new ConflictError(
          `Iteration “${name}” must remain within the PI dates.`,
          [{ id, name }],
        );
      }
      const updated = requireRecord(
        await tx
          .update(pis)
          .set({ ...data, updatedBy: resolveActor(options.actor) })
          .where(eq(pis.id, id))
          .returning(),
        'PI',
      );
      if (updated.recordStatus !== pi.recordStatus)
        await reconcileCadence(tx, pi.trainId, updated.updatedBy);
      return updated;
    },
    'A PI with this name already exists in this ART.',
  );
}

export async function deletePi(
  db: PgliteDatabase,
  piId: string,
  options: { confirm?: boolean } = {},
) {
  const { id } = validate(IdPathSchema, { id: piId });
  return writeOrganization(
    db,
    async (tx) => {
      await guardWorkItemReferences(tx, eq(workItems.piId, id), 'PI');
      await guardPiBriefReferences(tx, { piId: id });
      if (await tx.$count(features, eq(features.piId, id)))
        throw new ConflictError(
          'Reassign or remove this PI’s Features before deleting it.',
        );
      if (
        await tx.$count(
          teamPiVelocityOverrides,
          eq(teamPiVelocityOverrides.piId, id),
        )
      )
        throw new ConflictError('This PI has Team velocity overrides.');
      if (await tx.$count(iterations, eq(iterations.piId, id)))
        throw new ConflictError(
          'Remove the PI’s Iterations before deleting it.',
        );
      await deleteDependentConfiguration(
        tx,
        { kind: 'pi', id },
        options.confirm === true,
      );
      return requireRecord(
        await tx.delete(pis).where(eq(pis.id, id)).returning(),
        'PI',
      );
    },
    'Remove the PI’s Iterations before deleting it.',
  );
}

export async function listIterations(
  db: PgliteDatabase,
  piId: string,
  {
    teamId,
    includeArchived,
  }: { teamId?: string; includeArchived?: boolean } = {},
) {
  const { id } = validate(IdPathSchema, { id: piId });
  if (teamId !== undefined) validate(IdPathSchema, { id: teamId });
  return db.transaction(async (tx) => {
    const pi = await getPi(tx, id);
    const rows = await getIterations(tx, id, includeArchived);
    if (!teamId)
      return rows.map((iteration) => ({
        ...iteration,
        teamSchedule: undefined,
      }));
    const team = requireRecord(
      await tx.select().from(teams).where(eq(teams.id, teamId)),
      'Team',
    );
    if (team.trainId !== pi.trainId)
      throw new ConflictError('The Team and PI must belong to the same ART.');
    return rows.map((iteration) => ({
      ...iteration,
      teamSchedule: computeTeamIterationSchedule(
        iteration,
        team.id,
        team.sprintOffsetWorkdays,
      ),
    }));
  });
}

async function validateIteration(
  db: PgliteDatabase,
  candidate: Pick<Iteration, 'startDate' | 'endDate'> & { id?: string },
  pi: Pi,
) {
  const issue = validateIterationInPi(
    candidate,
    pi,
    await getIterations(db, pi.id, true),
  );
  switch (issue?.reason) {
    case 'date-order':
      throw new ValidationError(
        'Iteration end date must be on or after its start date.',
      );
    case 'weekend-boundary':
      throw new ValidationError(
        'Iteration dates must fall Monday through Friday.',
      );
    case 'outside-pi':
      throw new ConflictError(
        `Iteration dates must be within PI “${pi.name}”.`,
      );
    case 'overlap': {
      const { id, name } = issue.conflictingRecord;
      throw new ConflictError(`Iteration dates overlap “${name}” in this PI.`, [
        { id, name },
      ]);
    }
  }
}

export async function createIteration(
  db: PgliteDatabase,
  piId: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: piId });
  const data = validate(CreateIterationSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      const pi = await getPi(tx, id);
      requireActive(pi, 'PI');
      await validateIteration(tx, data, pi);
      const created = requireRecord(
        await tx
          .insert(iterations)
          .values({ ...data, piId: id, createdBy: actor, updatedBy: actor })
          .returning(),
        'Iteration',
      );
      await reconcileDatedExternalLandingSprintsForArtInTx(
        tx,
        pi.trainId,
        actor,
      );
      return created;
    },
    'An Iteration with this name already exists in this PI.',
  );
}

export async function updateIteration(
  db: PgliteDatabase,
  iterationId: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: iterationId });
  const data = validate(UpdateIterationSchema, input);
  return writeOrganization(
    db,
    async (tx) => {
      const iteration = requireRecord(
        await tx.select().from(iterations).where(eq(iterations.id, id)),
        'Iteration',
      );
      const pi = await getPi(tx, iteration.piId);
      const candidate = { ...iteration, ...data };
      if (candidate.recordStatus === 'active') {
        requireActive(pi, 'PI');
        await validateIteration(tx, candidate, pi);
      } else if (Object.keys(data).some((key) => key !== 'recordStatus')) {
        throw new ConflictError(
          'Archived Sprints must be reactivated before editing.',
        );
      }
      if (
        (data.startDate !== undefined &&
          data.startDate !== iteration.startDate) ||
        (data.endDate !== undefined && data.endDate !== iteration.endDate)
      ) {
        const calendar = await tx
          .select({ ceremony: sprintCeremonies, team: teams })
          .from(sprintCeremonies)
          .innerJoin(teams, eq(sprintCeremonies.teamId, teams.id))
          .where(eq(sprintCeremonies.iterationId, id));
        for (const { ceremony, team } of calendar) {
          if (ceremony.date === null) continue;
          const next = computeTeamIterationSchedule(
            { ...iteration, ...data },
            team.id,
            team.sprintOffsetWorkdays,
          );
          if (
            ceremony.date < next.scheduledStartDate ||
            ceremony.date > next.scheduledEndDate
          )
            throw new ConflictError(
              `This change would leave ceremony "${ceremony.name}" outside Iteration "${iteration.name}".`,
            );
        }
      }
      const updated = requireRecord(
        await tx
          .update(iterations)
          .set({ ...data, updatedBy: resolveActor(options.actor) })
          .where(eq(iterations.id, id))
          .returning(),
        'Iteration',
      );
      if (
        updated.recordStatus !== iteration.recordStatus ||
        updated.startDate !== iteration.startDate ||
        updated.endDate !== iteration.endDate
      )
        await reconcileCadence(tx, pi.trainId, updated.updatedBy);
      return updated;
    },
    'An Iteration with this name already exists in this PI.',
  );
}

export async function deleteIteration(db: PgliteDatabase, iterationId: string) {
  const { id } = validate(IdPathSchema, { id: iterationId });
  return writeOrganization(db, async (tx) => {
    await guardBufferReferences(tx, eq(buffers.iterationId, id), 'Sprint');
    await guardPiBriefReferences(tx, { iterationId: id });
    await guardExternalDependencyReferences(
      tx,
      eq(externalDependencies.landingSprintId, id),
      'Sprint',
    );
    await guardWorkItemReferences(tx, eq(workItems.sprintId, id), 'Iteration');
    if (
      await tx.$count(
        overheadDeductions,
        eq(overheadDeductions.iterationId, id),
      )
    )
      throw new ConflictError('This Iteration has overhead deductions.');
    if (await tx.$count(sprintCeremonies, eq(sprintCeremonies.iterationId, id)))
      throw new ConflictError('This Iteration has Sprint ceremonies.');
    const deleted = requireRecord(
      await tx.delete(iterations).where(eq(iterations.id, id)).returning(),
      'Iteration',
    );
    const pi = await getPi(tx, deleted.piId);
    await reconcileDatedExternalLandingSprintsForArtInTx(
      tx,
      pi.trainId,
      resolveActor(),
    );
    return deleted;
  });
}

export async function getOrganizationContextTree(db: PgliteDatabase) {
  return db.transaction(async (tx) => {
    const trainRows = await tx
      .select()
      .from(trains)
      .where(eq(trains.recordStatus, 'active'))
      .orderBy(asc(trains.name), asc(trains.id));
    const teamRows = await tx
      .select()
      .from(teams)
      .where(eq(teams.recordStatus, 'active'))
      .orderBy(asc(teams.name), asc(teams.id));
    const piRows = await listPis(tx);
    return {
      trains: trainRows.flatMap((train) => {
        const activeTeams = teamRows.filter(
          (team) => team.trainId === train.id,
        );
        return activeTeams.length
          ? [
              {
                id: train.id,
                name: train.name,
                recordStatus: train.recordStatus,
                teams: activeTeams.map(
                  ({
                    id,
                    name,
                    sprintOffsetWorkdays,
                    hoursPerDay,
                    recordStatus,
                  }) => ({
                    id,
                    name,
                    sprintOffsetWorkdays,
                    hoursPerDay,
                    recordStatus,
                  }),
                ),
                pis: piRows
                  .filter((pi) => pi.trainId === train.id)
                  .map(
                    ({
                      id,
                      name,
                      startDate,
                      endDate,
                      lifecycleStatus,
                      recordStatus,
                      iterations,
                    }) => ({
                      id,
                      name,
                      startDate,
                      endDate,
                      lifecycleStatus,
                      recordStatus,
                      iterations: iterations.map(
                        ({ id, name, kind, startDate, endDate }) => ({
                          id,
                          name,
                          kind,
                          startDate,
                          endDate,
                        }),
                      ),
                    }),
                  ),
              },
            ]
          : [];
      }),
    };
  });
}
