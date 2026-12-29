import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { auditColumns } from './common';
import { iterations, trains } from './organization';
import { workItems } from './work-items';

export const workItemDependencies = pgTable(
  'work_item_dependencies',
  {
    ...auditColumns(),
    fromWorkItemId: text('from_work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    toWorkItemId: text('to_work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    name: text('name'),
    note: text('note'),
  },
  (t) => [
    check(
      'work_item_dependencies_no_self',
      sql`${t.fromWorkItemId} <> ${t.toWorkItemId}`,
    ),
    check(
      'work_item_dependencies_name_valid',
      sql`${t.name} is null or (length(trim(${t.name})) > 0 and length(${t.name}) <= 160)`,
    ),
    check('work_item_dependencies_note_valid', sql`length(${t.note}) <= 2000`),
    uniqueIndex('work_item_dependencies_pair_unique').on(
      t.fromWorkItemId,
      t.toWorkItemId,
    ),
    index('work_item_dependencies_from_idx').on(t.fromWorkItemId),
    index('work_item_dependencies_to_idx').on(t.toWorkItemId),
  ],
);

export const externalDependencies = pgTable(
  'external_dependencies',
  {
    ...auditColumns(),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    provider: text('provider').notNull(),
    contact: text('contact'),
    expectedDate: text('expected_date'),
    landingSprintId: text('landing_sprint_id').references(() => iterations.id, {
      onDelete: 'restrict',
    }),
    status: text('status', { enum: ['upcoming', 'arrived'] })
      .notNull()
      .default('upcoming'),
    direction: text('direction', { enum: ['predecessor', 'successor'] })
      .notNull()
      .default('predecessor'),
    landingSprintManual: boolean('landing_sprint_manual')
      .notNull()
      .default(false),
    lastArrivedAt: timestamp('last_arrived_at', { withTimezone: true }),
    note: text('note'),
    mutationVersion: integer('mutation_version').notNull().default(1),
  },
  (t) => [
    check(
      'external_dependencies_title_valid',
      sql`length(trim(${t.title})) > 0 and length(${t.title}) <= 160`,
    ),
    check(
      'external_dependencies_provider_valid',
      sql`length(trim(${t.provider})) > 0 and length(${t.provider}) <= 120`,
    ),
    check(
      'external_dependencies_contact_valid',
      sql`length(${t.contact}) <= 200`,
    ),
    check(
      'external_dependencies_expected_date_valid',
      sql`${t.expectedDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'external_dependencies_direction_valid',
      sql`${t.direction} in ('predecessor','successor')`,
    ),
    check(
      'external_dependencies_outgoing_status_valid',
      sql`${t.direction} = 'predecessor' or ${t.status} = 'upcoming'`,
    ),
    check(
      'external_dependencies_status_valid',
      sql`${t.status} in ('upcoming','arrived')`,
    ),
    check('external_dependencies_note_valid', sql`length(${t.note}) <= 2000`),
    check(
      'external_dependencies_version_valid',
      sql`${t.mutationVersion} >= 1`,
    ),
    index('external_dependencies_train_status_idx').on(t.trainId, t.status),
    index('external_dependencies_landing_sprint_idx').on(t.landingSprintId),
  ],
);

const { createdAt, createdBy } = auditColumns();
export const workItemExternalDependencies = pgTable(
  'work_item_external_dependencies',
  {
    externalDependencyId: text('external_dependency_id')
      .notNull()
      .references(() => externalDependencies.id, { onDelete: 'cascade' }),
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    createdAt,
    createdBy,
  },
  (t) => [
    primaryKey({ columns: [t.externalDependencyId, t.workItemId] }),
    index('work_item_external_dependencies_item_idx').on(t.workItemId),
  ],
);
