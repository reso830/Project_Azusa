import { sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { auditColumns } from './common';
import { members, teams } from './organization';

export const memberPreferences = pgTable(
  'member_preferences',
  {
    ...auditColumns(),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    homeTimeZone: text('home_time_zone').notNull(),
    additionalTimeZones: jsonb('additional_time_zones')
      .$type<string[]>()
      .notNull()
      .default([]),
    weekStartsOn: text('week_starts_on', { enum: ['monday', 'sunday'] })
      .notNull()
      .default('monday'),
    startupScreen: text('startup_screen').notNull().default('capacity'),
    defaultTeamId: text('default_team_id').references(() => teams.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    uniqueIndex('member_preferences_member_id_unique').on(t.memberId),
    index('member_preferences_default_team_id_idx').on(t.defaultTeamId),
    check(
      'member_preferences_home_time_zone_valid',
      sql`length(trim(${t.homeTimeZone})) > 0`,
    ),
    check(
      'member_preferences_additional_time_zones_valid',
      sql`case when jsonb_typeof(${t.additionalTimeZones}) = 'array' then jsonb_array_length(${t.additionalTimeZones}) <= 2 else false end`,
    ),
    check(
      'member_preferences_week_starts_on_valid',
      sql`${t.weekStartsOn} in ('monday', 'sunday')`,
    ),
    check(
      'member_preferences_startup_screen_valid',
      sql`length(trim(${t.startupScreen})) > 0`,
    ),
  ],
);
