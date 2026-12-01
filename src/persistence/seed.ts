import Holidays from 'date-holidays';
import { and, eq, gte, sql } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '../domain/audit/actor';
import { getServerTodayIsoDate } from '../domain/calendar/iso-week';
import {
  getHolidaySeedYears,
  isEstimatedHolidayRule,
} from '../domain/organization/holidays';
import { defaultLocations } from '../domain/organization/default-locations';
import { absenceTypes, holidays, locations } from './schema';

type SeedOptions = { actor?: string; today?: string };
type HolidayWriter = Pick<PgliteDatabase, 'execute' | 'update' | 'delete'>;
type Location = typeof locations.$inferSelect;

const initialAbsenceTypes = [
  { code: 'AL', name: 'Annual leave', color: '#C00000', affectsCapacity: true },
  { code: 'SL', name: 'Sick leave', color: '#C55A11', affectsCapacity: true },
  { code: 'HD', name: 'Half day', color: '#BF9000', affectsCapacity: true },
  {
    code: 'BT',
    name: 'Business trip',
    color: '#C4398D',
    affectsCapacity: false,
  },
  {
    code: 'WFH',
    name: 'Work from home',
    color: '#7030A0',
    affectsCapacity: false,
  },
  {
    code: 'ON_SITE',
    name: 'On-site',
    color: '#EAE6DF',
    affectsCapacity: false,
  },
] satisfies (typeof absenceTypes.$inferInsert)[];

const legacyAbsenceColors: Record<string, string> = {
  AL: '#4A7FD4',
  SL: '#CC5A7A',
  HD: '#A8C3EE',
  BT: '#E5E9F0',
  WFH: '#DCE8DF',
};

export function supportsHolidaySubdivision(
  countryCode: string,
  subdivisionCode: string,
): boolean {
  return Object.hasOwn(
    new Holidays().getStates(countryCode) ?? {},
    subdivisionCode,
  );
}

export function generateLibraryHolidaysForYear(
  location: Location,
  year: number,
) {
  const calendar = location.subdivisionCode
    ? new Holidays(location.countryCode, location.subdivisionCode)
    : new Holidays(location.countryCode);
  return calendar.getHolidays(year).flatMap((holiday) => {
    if (holiday.type !== 'public' && holiday.type !== 'bank') return [];
    const date = holiday.date.slice(0, 10);
    if (location.librarySeedCutoffDate && date < location.librarySeedCutoffDate)
      return [];
    return [
      {
        locationId: location.id,
        date,
        name: holiday.name,
        source: 'library' as const,
        confirmed: !isEstimatedHolidayRule(holiday.rule),
      },
    ];
  });
}

async function insertLibraryHolidays(
  db: HolidayWriter,
  location: Location,
  years: readonly number[],
  actor: string,
) {
  const rows = years.flatMap((year) =>
    generateLibraryHolidaysForYear(location, year),
  );
  if (!rows.length) return;

  // Baseline migration folders also run this seeder. Use the F002 column set.
  await db.execute(sql`
    INSERT INTO ${holidays}
      (id, location_id, date, name, source, confirmed, created_by, updated_by)
    VALUES ${sql.join(
      rows.map(
        (
          row,
        ) => sql`(${crypto.randomUUID()}, ${row.locationId}, ${row.date}, ${row.name},
          ${row.source}, ${row.confirmed}, ${actor}, ${actor})`,
      ),
      sql`, `,
    )}
    ON CONFLICT DO NOTHING
  `);
}

// Use the caller's transaction so the rows and seed tracking are committed together.
export async function seedLocationHolidays(
  db: HolidayWriter,
  location: Location,
  years: readonly number[],
  options: SeedOptions = {},
) {
  const missingYears = years.filter(
    (year) => !location.seededYears.includes(year),
  );
  if (!missingYears.length) return;

  const actor = resolveActor(options.actor);
  await insertLibraryHolidays(db, location, missingYears, actor);
  const seededYears = [
    ...new Set([...location.seededYears, ...missingYears]),
  ].sort((a, b) => a - b);
  await db
    .update(locations)
    .set({ seededYears, lastRefreshedAt: new Date(), updatedBy: actor })
    .where(eq(locations.id, location.id));
}

// Run within the same transaction as the jurisdiction edit.
export async function reseedFutureLocationHolidays(
  db: HolidayWriter,
  location: Location,
  todayIsoDate: string,
  years: readonly number[],
  options: SeedOptions = {},
) {
  const actor = resolveActor(options.actor);
  await db
    .delete(holidays)
    .where(
      and(
        eq(holidays.locationId, location.id),
        eq(holidays.source, 'library'),
        gte(holidays.date, todayIsoDate),
      ),
    );
  await insertLibraryHolidays(
    db,
    { ...location, librarySeedCutoffDate: todayIsoDate },
    years,
    actor,
  );
  await db
    .update(locations)
    .set({
      librarySeedCutoffDate: todayIsoDate,
      seededYears: [...new Set(years)].sort((a, b) => a - b),
      lastRefreshedAt: new Date(),
      updatedBy: actor,
    })
    .where(eq(locations.id, location.id));
}

export async function seedReferenceData(
  db: PgliteDatabase,
  options: SeedOptions = {},
) {
  const today = options.today ?? getServerTodayIsoDate();
  const years = getHolidaySeedYears(Number(today.slice(0, 4)));
  const actor = resolveActor(options.actor);
  await db.transaction(async (tx) => {
    const hasKarnatakaCalendar =
      supportsHolidaySubdivision('IN', 'KA') &&
      new Holidays('IN', 'KA').getHolidays(Number(today.slice(0, 4))).length >
        0;
    await tx
      .insert(locations)
      .values(
        defaultLocations.map((location) => ({
          ...(location.code === 'IN' && !hasKarnatakaCalendar
            ? {
                ...location,
                subdivisionCode: null,
                calendarSource: 'Public holidays, IN',
              }
            : location),
          createdBy: actor,
          updatedBy: actor,
        })),
      )
      .onConflictDoNothing();
    await tx
      .insert(absenceTypes)
      .values(
        initialAbsenceTypes.map((absenceType) => ({
          ...absenceType,
          createdBy: actor,
          updatedBy: actor,
        })),
      )
      .onConflictDoNothing();
    for (const { code, color } of initialAbsenceTypes) {
      const previous = legacyAbsenceColors[code];
      if (previous) {
        await tx
          .update(absenceTypes)
          .set({ color, updatedBy: actor })
          .where(
            and(eq(absenceTypes.code, code), eq(absenceTypes.color, previous)),
          );
      }
    }
    for (const location of await tx.select().from(locations)) {
      await seedLocationHolidays(tx, location, years, { actor });
    }
  });
}
