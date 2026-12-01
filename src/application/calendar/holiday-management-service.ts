import {
  and,
  asc,
  between,
  eq,
  exists,
  gte,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '../../domain/audit/actor';
import { getServerTodayIsoDate } from '../../domain/calendar/iso-week';
import * as schema from '../../domain/calendar/schemas';
import { makeLibrarySourceKey } from '../../domain/calendar/holiday-overrides';
import { isWeekday } from '../../domain/organization/cadence';
import { IdPathSchema } from '../../domain/organization/schemas';
import { resolveEffectiveLocationHolidays } from '../../domain/organization/holidays';
import {
  holidays,
  holidaySuppressions,
  locations,
  members,
  memberTeamAssignments as assignments,
  teams,
  trains,
} from '../../persistence/schema';
import { generateLibraryHolidaysForYear } from '../../persistence/seed';
import {
  requireActive,
  requireRecord,
  validate,
  writeOrganization,
  type OrganizationOptions,
  type OrganizationTransaction as Tx,
} from '../organization/errors';

export function holidayWindow(start: string, end: string) {
  return or(
    between(holidays.date, start, end),
    between(sql`left(${holidays.overridesLibraryKey}, 10)`, start, end),
  );
}

function suppressionRows(tx: Tx, ids: string[], start?: string, end?: string) {
  return tx
    .select()
    .from(holidaySuppressions)
    .where(
      and(
        inArray(holidaySuppressions.locationId, ids),
        start && end
          ? between(holidaySuppressions.originalDate, start, end)
          : undefined,
      ),
    )
    .orderBy(
      asc(holidaySuppressions.originalDate),
      asc(holidaySuppressions.originalName),
      asc(holidaySuppressions.id),
    );
}

function indexSuppressions(
  rows: readonly (typeof holidaySuppressions.$inferSelect)[],
) {
  const result = new Map<string, Set<string>>();
  for (const { locationId, librarySourceKey } of rows) {
    if (!result.has(locationId)) result.set(locationId, new Set());
    result.get(locationId)!.add(librarySourceKey);
  }
  return result;
}

export async function readHolidaySuppressionKeys(
  tx: Tx,
  ids: string[],
  start?: string,
  end?: string,
) {
  return indexSuppressions(await suppressionRows(tx, ids, start, end));
}

function yearBounds(year: number): [string, string] {
  return [`${year}-01-01`, `${year}-12-31`];
}

async function activeLocation(tx: Tx, id: string) {
  const location = requireRecord(
    await tx.select().from(locations).where(eq(locations.id, id)),
    'Location',
  );
  requireActive(location, 'Location');
  return location;
}

function findHoliday(tx: Tx, id: string) {
  return tx
    .select()
    .from(holidays)
    .where(eq(holidays.id, id))
    .then((rows) => requireRecord(rows, 'Holiday'));
}

function libraryKey(row: Pick<typeof holidays.$inferSelect, 'date' | 'name'>) {
  return makeLibrarySourceKey(row.date, row.name);
}

async function readAnnualLocations(tx: Tx, trainId?: string) {
  if (trainId) {
    requireActive(
      requireRecord(
        await tx.select().from(trains).where(eq(trains.id, trainId)),
        'ART',
      ),
      'ART',
    );
  }
  const today = getServerTodayIsoDate();
  const locationsWithMembers = await tx
    .select({
      location: locations,
      memberCount: tx.$count(
        members,
        and(
          eq(members.locationId, locations.id),
          trainId
            ? and(
                eq(members.recordStatus, 'active'),
                exists(
                  tx
                    .select({ id: assignments.id })
                    .from(assignments)
                    .innerJoin(teams, eq(teams.id, assignments.teamId))
                    .where(
                      and(
                        eq(assignments.memberId, members.id),
                        eq(teams.trainId, trainId),
                        eq(teams.recordStatus, 'active'),
                        lte(assignments.startDate, today),
                        or(
                          isNull(assignments.endDate),
                          gte(assignments.endDate, today),
                        ),
                      ),
                    ),
                ),
              )
            : undefined,
        ),
      ),
    })
    .from(locations)
    .where(eq(locations.recordStatus, 'active'))
    .orderBy(asc(locations.code), asc(locations.id));
  return trainId
    ? locationsWithMembers.filter(({ memberCount }) => memberCount > 0)
    : locationsWithMembers;
}

export function getAnnualHolidays(db: PgliteDatabase, input: unknown) {
  const { year, trainId } = validate(schema.AnnualHolidaysQuerySchema, input);
  const [start, end] = yearBounds(year);
  return db.transaction(async (tx) => {
    const locationsWithMembers = await readAnnualLocations(tx, trainId);
    const ids = locationsWithMembers.map(({ location }) => location.id);
    const suppressions = await suppressionRows(tx, ids, start, end);
    const rows = await tx
      .select()
      .from(holidays)
      .where(and(inArray(holidays.locationId, ids), holidayWindow(start, end)))
      .orderBy(asc(holidays.date), asc(holidays.name), asc(holidays.id));
    const effective = resolveEffectiveLocationHolidays(
      rows,
      indexSuppressions(suppressions),
    ).filter(({ date }) => start <= date && date <= end);
    return {
      year,
      holidays: effective,
      suppressions,
      totalCount: effective.length,
      locations: locationsWithMembers.map(({ location, memberCount }) => {
        const owned = effective.filter(
          ({ locationId }) => locationId === location.id,
        );
        return {
          ...location,
          memberCount,
          holidayCount: owned.length,
          weekdayHolidayCount: owned.filter(({ date }) => isWeekday(date))
            .length,
        };
      }),
    };
  });
}

export function createOperationalHoliday(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const data = validate(schema.CreateOperationalHolidaySchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    await activeLocation(tx, data.locationId);
    const holiday = requireRecord(
      await tx
        .insert(holidays)
        .values({
          ...data,
          createdBy: actor,
          updatedBy: actor,
        })
        .returning(),
      'Holiday',
    );
    return { holiday };
  });
}

export function updateOperationalHoliday(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  validate(IdPathSchema, { id });
  const data = validate(schema.UpdateOperationalHolidaySchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      const current = await findHoliday(tx, id);
      await activeLocation(tx, current.locationId);
      if (current.source !== 'library') {
        const holiday = requireRecord(
          await tx
            .update(holidays)
            .set({ ...data, updatedBy: actor })
            .where(eq(holidays.id, id))
            .returning(),
          'Holiday',
        );
        return { holiday, createdManualOverride: false };
      }
      const { locationId, date, name, portion, confirmed } = current;
      const holiday = requireRecord(
        await tx
          .insert(holidays)
          .values({
            locationId,
            date,
            name,
            portion,
            confirmed,
            ...data,
            source: 'manual',
            overridesLibraryKey: libraryKey(current),
            createdBy: actor,
            updatedBy: actor,
          })
          .returning(),
        'Holiday',
      );
      return { holiday, createdManualOverride: true };
    },
    'This public holiday already has a manual override; edit the manual override directly.',
  );
}

export function deleteOperationalHoliday(
  db: PgliteDatabase,
  id: string,
  { suppressLibrary = false }: { suppressLibrary?: boolean } = {},
  options: OrganizationOptions = {},
) {
  validate(IdPathSchema, { id });
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    const current = await findHoliday(tx, id);
    const { locationId, overridesLibraryKey, source } = current;
    await activeLocation(tx, locationId);
    const key =
      source === 'library' ? libraryKey(current) : overridesLibraryKey;
    const suppress = key !== null && (source === 'library' || suppressLibrary);
    if (source === 'library') {
      await tx
        .delete(holidays)
        .where(
          and(
            eq(holidays.locationId, locationId),
            eq(holidays.overridesLibraryKey, key!),
          ),
        );
    } else {
      await tx.delete(holidays).where(eq(holidays.id, id));
    }
    if (suppress && key) {
      const originalDate = key.slice(0, 10);
      const matching = await tx
        .select()
        .from(holidays)
        .where(
          and(
            eq(holidays.locationId, locationId),
            eq(holidays.date, originalDate),
            eq(holidays.source, 'library'),
          ),
        );
      const original = matching.find((row) => libraryKey(row) === key);
      await tx
        .insert(holidaySuppressions)
        .values({
          locationId,
          librarySourceKey: key,
          originalDate,
          originalName: original?.name ?? key.slice(11),
          createdBy: actor,
          updatedBy: actor,
        })
        .onConflictDoNothing();
    }
    return {
      id,
      deleted: true as const,
      revertedToLibrary: source === 'manual' && key !== null && !suppress,
      suppressedLibraryHoliday: suppress,
    };
  });
}

export function restoreSuppressedHoliday(db: PgliteDatabase, id: string) {
  validate(IdPathSchema, { id });
  return writeOrganization(db, async (tx) => {
    const { locationId, librarySourceKey, originalDate } = requireRecord(
      await tx
        .select()
        .from(holidaySuppressions)
        .where(eq(holidaySuppressions.id, id)),
      'Holiday suppression',
    );
    await activeLocation(tx, locationId);
    const rows = await tx
      .select()
      .from(holidays)
      .where(
        and(
          eq(holidays.locationId, locationId),
          holidayWindow(originalDate, originalDate),
        ),
      );
    const original = rows.find(
      (row) => row.source === 'library' && libraryKey(row) === librarySourceKey,
    );
    await tx.delete(holidaySuppressions).where(eq(holidaySuppressions.id, id));
    const effective = Boolean(
      original &&
      resolveEffectiveLocationHolidays(rows).some(
        (row) => row.id === original.id,
      ),
    );
    return {
      restored: true as const,
      id,
      locationId,
      librarySourceKey,
      libraryRowAvailable: Boolean(original),
      effective,
      effectiveReason: effective
        ? null
        : original
          ? ('overridden_by_company_or_manual' as const)
          : ('library_row_missing' as const),
      warning: original
        ? null
        : ('library_holiday_no_longer_generated' as const),
    };
  });
}

export function refreshLibraryHolidays(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { year, locationId } = validate(schema.RefreshHolidaysSchema, input);
  const [start, end] = yearBounds(year);
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    const targets = locationId
      ? [await activeLocation(tx, locationId)]
      : await tx
          .select()
          .from(locations)
          .where(eq(locations.recordStatus, 'active'))
          .orderBy(asc(locations.code), asc(locations.id));
    let insertedLibraryCount = 0;
    let preservedOverrideCount = 0;
    let suppressedActiveCount = 0;
    const suppressions = await readHolidaySuppressionKeys(
      tx,
      targets.map(({ id }) => id),
      start,
      end,
    );
    for (const location of targets) {
      const scope = and(
        eq(holidays.locationId, location.id),
        between(holidays.date, start, end),
      );
      await tx
        .delete(holidays)
        .where(and(scope, eq(holidays.source, 'library')));
      const rows = generateLibraryHolidaysForYear(location, year).filter(
        ({ date }) => start <= date && date <= end,
      );
      const activeKeys = new Set(rows.map(libraryKey));
      for (const key of suppressions.get(location.id) ?? []) {
        if (activeKeys.has(key)) suppressedActiveCount++;
      }
      if (rows.length) {
        insertedLibraryCount += (
          await tx
            .insert(holidays)
            .values(
              rows.map((row) => ({
                ...row,
                createdBy: actor,
                updatedBy: actor,
              })),
            )
            .onConflictDoNothing()
            .returning({ id: holidays.id })
        ).length;
      }
      preservedOverrideCount += await tx.$count(
        holidays,
        and(
          eq(holidays.locationId, location.id),
          holidayWindow(start, end),
          inArray(holidays.source, ['company', 'manual']),
        ),
      );
      await tx
        .update(locations)
        .set({
          seededYears: [...new Set([...location.seededYears, year])].sort(
            (a, b) => a - b,
          ),
          lastRefreshedAt: new Date(),
          updatedBy: actor,
        })
        .where(eq(locations.id, location.id));
    }
    return {
      year,
      refreshedLocationIds: targets.map(({ id }) => id),
      insertedLibraryCount,
      preservedOverrideCount,
      suppressedActiveCount,
    };
  });
}
