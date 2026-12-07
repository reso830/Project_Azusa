import { and, asc, eq } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '../../domain/audit/actor';
import { IdPathSchema } from '../../domain/organization/schemas';
import {
  resolveTeamAllocationDefaultsView,
  UpdateTeamDefaultsSchema,
} from '../../domain/settings/schemas';
import {
  categories,
  teamCategoryDefaults,
  teamOverheadDefaults,
  teams,
  trains,
} from '../../persistence/schema';
import {
  type OrganizationOptions,
  type OrganizationTransaction as Tx,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  writeOrganization,
} from '../organization/errors';

async function readTeam(tx: Tx, teamId: string) {
  return requireRecord(
    await tx
      .select({
        team: teams,
        trainName: trains.name,
        trainStatus: trains.recordStatus,
      })
      .from(teams)
      .innerJoin(trains, eq(trains.id, teams.trainId))
      .where(eq(teams.id, teamId)),
    'Team',
  );
}

function readCategories(tx: Tx, trainId: string) {
  return tx
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.trainId, trainId),
        eq(categories.recordStatus, 'active'),
      ),
    )
    .orderBy(asc(categories.sortOrder), asc(categories.id));
}

async function readAllocationOverrides(tx: Tx, teamId: string) {
  const rows = await tx
    .select()
    .from(teamCategoryDefaults)
    .where(eq(teamCategoryDefaults.teamId, teamId));
  return new Map(
    rows.map(({ categoryId, overridePct }) => [categoryId, overridePct]),
  );
}

export function readTeamOverheadDefaults(
  tx: Tx,
  team: { id: string; trainId: string },
) {
  return tx
    .select({
      categoryId: categories.id,
      categoryName: categories.name,
      shortLabel: categories.shortLabel,
      color: categories.color,
      fixedHoursValue: teamOverheadDefaults.fixedHoursValue,
      percentValue: teamOverheadDefaults.percentValue,
    })
    .from(categories)
    .leftJoin(
      teamOverheadDefaults,
      and(
        eq(teamOverheadDefaults.categoryId, categories.id),
        eq(teamOverheadDefaults.teamId, team.id),
      ),
    )
    .where(
      and(
        eq(categories.trainId, team.trainId),
        eq(categories.kind, 'overhead'),
        eq(categories.recordStatus, 'active'),
      ),
    )
    .orderBy(asc(categories.sortOrder), asc(categories.id));
}

async function readDefaults(tx: Tx, teamId: string) {
  const { team, trainName } = await readTeam(tx, teamId);
  const {
    id,
    name,
    trainId,
    recordStatus,
    planningStyle,
    hoursPerDay,
    dailyStandupMinutes,
    velocityRollingWindow,
    seedNormalizedVelocity,
    deductionMode,
    sprintOffsetWorkdays,
    updatedAt,
  } = team;
  return {
    team: {
      id,
      name,
      trainId,
      trainName,
      recordStatus,
      planningStyle,
      hoursPerDay,
      dailyStandupMinutes,
      velocityRollingWindow,
      seedNormalizedVelocity,
      deductionMode,
      sprintOffsetWorkdays,
      updatedAt,
    },
    overheadDefaults: await readTeamOverheadDefaults(tx, team),
    allocationDefaults: resolveTeamAllocationDefaultsView(
      await readCategories(tx, trainId),
      await readAllocationOverrides(tx, teamId),
    ),
  };
}

export function getTeamDefaults(db: PgliteDatabase, teamId: string) {
  const { id } = validate(IdPathSchema, { id: teamId });
  return db.transaction((tx) => readDefaults(tx, id));
}

function validateTargets(
  rows: readonly { categoryId: string }[],
  catalog: readonly { id: string; kind: string }[],
  kind: 'overhead' | 'development',
) {
  const eligible = new Set(
    catalog.filter((row) => row.kind === kind).map((row) => row.id),
  );
  const selected = new Set(rows.map((row) => row.categoryId));
  if (
    selected.size !== rows.length ||
    [...selected].some((id) => !eligible.has(id))
  )
    throw new ValidationError(
      `Select distinct active ${kind} categories from the Team's ART.`,
    );
}

export function updateTeamDefaults(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { teamId, overheadDefaults, allocationOverrides, ...settings } =
    validate(UpdateTeamDefaultsSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    const { team, trainStatus } = await readTeam(tx, teamId);
    requireActive({ recordStatus: trainStatus }, 'ART');
    requireActive(team, 'Team');
    const catalog = await readCategories(tx, team.trainId);
    if (allocationOverrides) {
      validateTargets(allocationOverrides, catalog, 'development');
      const overrides = await readAllocationOverrides(tx, teamId);
      for (const { categoryId, overridePct } of allocationOverrides) {
        if (overridePct === null) overrides.delete(categoryId);
        else overrides.set(categoryId, overridePct);
      }
      if (!resolveTeamAllocationDefaultsView(catalog, overrides).isValid)
        throw new ValidationError(
          'Team development allocation defaults must total 100%.',
        );
      for (const { categoryId, overridePct } of allocationOverrides) {
        if (overridePct === null) {
          await tx
            .delete(teamCategoryDefaults)
            .where(
              and(
                eq(teamCategoryDefaults.teamId, teamId),
                eq(teamCategoryDefaults.categoryId, categoryId),
              ),
            );
        } else {
          await tx
            .insert(teamCategoryDefaults)
            .values({
              teamId,
              categoryId,
              overridePct,
              createdBy: actor,
              updatedBy: actor,
            })
            .onConflictDoUpdate({
              target: [
                teamCategoryDefaults.teamId,
                teamCategoryDefaults.categoryId,
              ],
              set: { overridePct, updatedBy: actor },
            });
        }
      }
    }
    if (overheadDefaults) {
      validateTargets(overheadDefaults, catalog, 'overhead');
      for (const { categoryId, ...values } of overheadDefaults) {
        await tx
          .insert(teamOverheadDefaults)
          .values({
            teamId,
            categoryId,
            ...values,
            createdBy: actor,
            updatedBy: actor,
          })
          .onConflictDoUpdate({
            target: [
              teamOverheadDefaults.teamId,
              teamOverheadDefaults.categoryId,
            ],
            set: { ...values, updatedBy: actor },
          });
      }
    }
    if (Object.keys(settings).length)
      await tx
        .update(teams)
        .set({ ...settings, updatedBy: actor })
        .where(eq(teams.id, teamId));
    return readDefaults(tx, teamId);
  });
}
