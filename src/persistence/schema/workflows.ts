import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { auditColumns } from './common';
import { trains } from './organization';

export const workflowStates = pgTable(
  'workflow_states',
  {
    ...auditColumns(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    stateType: text('state_type', {
      enum: ['waiting', 'active', 'done'],
    }).notNull(),
    color: text('color').notNull(),
    isSystemSeed: boolean('is_system_seed').notNull().default(false),
  },
  (t) => [
    check(
      'workflow_states_slug_valid',
      sql`${t.slug} ~ '^[a-z0-9]+(_[a-z0-9]+)*$'`,
    ),
    check('workflow_states_name_nonblank', sql`length(trim(${t.name})) > 0`),
    check(
      'workflow_states_type_valid',
      sql`${t.stateType} in ('waiting', 'active', 'done')`,
    ),
    check('workflow_states_color_valid', sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
    uniqueIndex('workflow_states_name_ci_unique').on(
      sql`lower(trim(${t.name}))`,
    ),
  ],
);

export const workflows = pgTable(
  'workflows',
  {
    ...auditColumns(),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['delivery', 'bug', 'custom'] }).notNull(),
    targetStateId: text('target_state_id')
      .notNull()
      .references(() => workflowStates.id, { onDelete: 'restrict' }),
  },
  (t) => [
    check('workflows_name_nonblank', sql`length(trim(${t.name})) > 0`),
    check(
      'workflows_kind_valid',
      sql`${t.kind} in ('delivery', 'bug', 'custom')`,
    ),
    uniqueIndex('workflows_train_name_ci_unique').on(
      t.trainId,
      sql`lower(trim(${t.name}))`,
    ),
  ],
);

export const workflowStateOrder = pgTable(
  'workflow_state_order',
  {
    id: auditColumns().id,
    workflowId: text('workflow_id')
      .notNull()
      .references(() => workflows.id, { onDelete: 'cascade' }),
    stateId: text('state_id')
      .notNull()
      .references(() => workflowStates.id, { onDelete: 'restrict' }),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [
    check('workflow_state_order_sort_nonnegative', sql`${t.sortOrder} >= 0`),
    uniqueIndex('workflow_state_order_state_unique').on(
      t.workflowId,
      t.stateId,
    ),
    uniqueIndex('workflow_state_order_sort_unique').on(
      t.workflowId,
      t.sortOrder,
    ),
  ],
);
