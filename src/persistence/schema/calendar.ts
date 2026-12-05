import { sql, type SQLWrapper } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { auditColumns } from './common';
import { iterations, members, teams } from './organization';

export const locations = pgTable(
  'locations',
  {
    ...auditColumns(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    countryCode: text('country_code').notNull(),
    subdivisionCode: text('subdivision_code'),
    timeZone: text('time_zone').notNull(),
    calendarSource: text('calendar_source').notNull(),
    lastRefreshedAt: timestamp('last_refreshed_at', {
      withTimezone: true,
      mode: 'date',
    }),
    seededYears: jsonb('seeded_years')
      .$type<number[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    librarySeedCutoffDate: text('library_seed_cutoff_date'),
    recordStatus: text('record_status', { enum: ['active', 'archived'] })
      .notNull()
      .default('active'),
  },
  (t) => [
    check('locations_code_nonempty', sql`length(trim(${t.code})) > 0`),
    check('locations_name_nonempty', sql`length(trim(${t.name})) > 0`),
    check('locations_country_code_valid', sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
    check(
      'locations_subdivision_code_valid',
      sql`${t.subdivisionCode} is null or ${t.subdivisionCode} ~ '^[A-Z0-9]{1,3}$'`,
    ),
    check(
      'locations_seed_cutoff_valid',
      sql`${t.librarySeedCutoffDate} is null or ${t.librarySeedCutoffDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'locations_record_status_valid',
      sql`${t.recordStatus} in ('active', 'archived')`,
    ),
    uniqueIndex('locations_code_ci_unique').on(sql`lower(trim(${t.code}))`),
  ],
);

export const holidays = pgTable(
  'holidays',
  {
    ...auditColumns(),
    locationId: text('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),
    date: text('date').notNull(),
    name: text('name').notNull(),
    portion: text('portion', { enum: ['full', 'half'] })
      .notNull()
      .default('full'),
    source: text('source', { enum: ['library', 'company', 'manual'] })
      .notNull()
      .default('library'),
    confirmed: boolean('confirmed').notNull().default(true),
    overridesLibraryKey: text('overrides_library_key'),
  },
  (t) => [
    check(
      'holidays_date_valid',
      sql`${t.date} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check('holidays_name_nonempty', sql`length(trim(${t.name})) > 0`),
    check('holidays_portion_valid', sql`${t.portion} in ('full', 'half')`),
    check(
      'holidays_source_valid',
      sql`${t.source} in ('library', 'company', 'manual')`,
    ),
    uniqueIndex('holidays_library_identity_unique')
      .on(t.locationId, t.date, t.name)
      .where(sql`${t.source} = 'library'`),
    index('holidays_location_date_idx').on(t.locationId, t.date),
    check(
      'holidays_override_key_valid',
      sql`${t.overridesLibraryKey} is null or (${t.source} = 'manual' and length(trim(${t.overridesLibraryKey})) > 0)`,
    ),
    uniqueIndex('holidays_manual_override_key_unique')
      .on(t.locationId, t.overridesLibraryKey)
      .where(sql`${t.overridesLibraryKey} is not null`),
  ],
);

export const absenceTypes = pgTable(
  'absence_types',
  {
    ...auditColumns(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    color: text('color').notNull(),
    affectsCapacity: boolean('affects_capacity').notNull(),
  },
  (t) => [
    check('absence_types_code_nonempty', sql`length(trim(${t.code})) > 0`),
    check('absence_types_name_nonempty', sql`length(trim(${t.name})) > 0`),
    check('absence_types_color_valid', sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
    uniqueIndex('absence_types_code_ci_unique').on(sql`lower(trim(${t.code}))`),
  ],
);

export const absences = pgTable(
  'absences',
  {
    ...auditColumns(),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'restrict' }),
    absenceTypeId: text('absence_type_id')
      .notNull()
      .references(() => absenceTypes.id, { onDelete: 'restrict' }),
    date: text('date').notNull(),
    portion: text('portion', { enum: ['full', 'am', 'pm'] })
      .notNull()
      .default('full'),
    planned: boolean('planned').notNull().default(true),
    status: text('status', { enum: ['active', 'cancelled'] })
      .notNull()
      .default('active'),
    extraHours: doublePrecision('extra_hours'),
    note: text('note'),
  },
  (t) => [
    check(
      'absences_date_valid',
      sql`${t.date} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check('absences_portion_valid', sql`${t.portion} in ('full', 'am', 'pm')`),
    check('absences_status_valid', sql`${t.status} in ('active', 'cancelled')`),
    check(
      'absences_extra_hours_valid',
      sql`${t.extraHours} is null or ${t.extraHours} >= 0`,
    ),
    index('absences_member_date_idx').on(t.memberId, t.date),
  ],
);

const isoDatePattern = (column: SQLWrapper) =>
  sql`${column} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`;

const nonblank = (column: SQLWrapper) => sql`length(trim(${column})) > 0`;

const quarterHourDuration = (column: SQLWrapper) =>
  sql`${column} > 0 and ${column} <= 1440 and ${column} % 15 = 0`;

export const holidaySuppressions = pgTable(
  'holiday_suppressions',
  {
    ...auditColumns(),
    locationId: text('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),
    librarySourceKey: text('library_source_key').notNull(),
    originalDate: text('original_date').notNull(),
    originalName: text('original_name').notNull(),
  },
  (t) => [
    check('holiday_suppressions_key_nonempty', nonblank(t.librarySourceKey)),
    check('holiday_suppressions_date_valid', isoDatePattern(t.originalDate)),
    check('holiday_suppressions_name_nonempty', nonblank(t.originalName)),
    uniqueIndex('holiday_suppressions_location_key_unique').on(
      t.locationId,
      t.librarySourceKey,
    ),
    index('holiday_suppressions_location_date_idx').on(
      t.locationId,
      t.originalDate,
    ),
  ],
);

export const plannedOvertime = pgTable(
  'planned_overtime',
  {
    ...auditColumns(),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'restrict' }),
    date: text('date').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    kind: text('kind', { enum: ['planned', 'actual'] })
      .notNull()
      .default('planned'),
    note: text('note'),
  },
  (t) => [
    check(
      'planned_overtime_kind_valid',
      sql`${t.kind} in ('planned', 'actual')`,
    ),
    check('planned_overtime_date_valid', isoDatePattern(t.date)),
    check(
      'planned_overtime_duration_valid',
      quarterHourDuration(t.durationMinutes),
    ),
    uniqueIndex('planned_overtime_member_date_kind_unique').on(
      t.memberId,
      t.date,
      t.kind,
    ),
  ],
);

export const sprintCeremonies = pgTable(
  'sprint_ceremonies',
  {
    ...auditColumns(),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    iterationId: text('iteration_id')
      .notNull()
      .references(() => iterations.id, { onDelete: 'restrict' }),
    isRecurringDaily: boolean('is_recurring_daily').notNull().default(false),
    date: text('date'),
    name: text('name').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
  },
  (t) => [
    check(
      'sprint_ceremonies_date_valid',
      sql`(${t.isRecurringDaily} and ${t.date} is null)
        or (not ${t.isRecurringDaily} and ${t.date} is not null and ${isoDatePattern(t.date)})`,
    ),
    check('sprint_ceremonies_name_nonempty', nonblank(t.name)),
    check(
      'sprint_ceremonies_duration_valid',
      quarterHourDuration(t.durationMinutes),
    ),
    uniqueIndex('sprint_ceremonies_daily_unique')
      .on(t.teamId, t.iterationId)
      .where(sql`${t.isRecurringDaily} = true`),
    index('sprint_ceremonies_team_iter_idx').on(
      t.teamId,
      t.iterationId,
      t.date,
    ),
    index('sprint_ceremonies_iteration_idx').on(t.iterationId),
  ],
);

export const meetings = pgTable(
  'meetings',
  {
    ...auditColumns(),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    date: text('date').notNull(),
    name: text('name').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    wholeTeam: boolean('whole_team').notNull().default(true),
  },
  (t) => [
    check('meetings_date_valid', isoDatePattern(t.date)),
    check('meetings_name_nonempty', nonblank(t.name)),
    check('meetings_duration_valid', quarterHourDuration(t.durationMinutes)),
    index('meetings_team_date_idx').on(t.teamId, t.date),
  ],
);

export const meetingAttendees = pgTable(
  'meeting_attendees',
  {
    ...auditColumns(),
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'restrict' }),
  },
  (t) => [
    uniqueIndex('meeting_attendees_unique').on(t.meetingId, t.memberId),
    index('meeting_attendees_member_idx').on(t.memberId),
  ],
);

export const milestones = pgTable(
  'milestones',
  {
    ...auditColumns(),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    date: text('date').notNull(),
    name: text('name').notNull(),
    scope: text('scope', { enum: ['team'] })
      .notNull()
      .default('team'),
  },
  (t) => [
    check('milestones_date_valid', isoDatePattern(t.date)),
    check('milestones_name_nonempty', nonblank(t.name)),
    check('milestones_scope_valid', sql`${t.scope} in ('team')`),
    index('milestones_team_date_idx').on(t.teamId, t.date),
  ],
);
