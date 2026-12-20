import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  timestamp,
  numeric,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import {
  FEATURE_PASTEL_TOKENS,
  type FeatureColorToken,
} from '@/domain/registry/feature-palette';
import { auditColumns } from './common';
import { pis, teams, trains } from './organization';

const { createdAt, updatedAt, createdBy, updatedBy } = auditColumns();
const featureColors = sql.join(
  FEATURE_PASTEL_TOKENS.map((token) => sql.raw(`'${token}'`)),
  sql`, `,
);

export const projects = pgTable(
  'projects',
  {
    ...auditColumns(),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    description: text('description'),
    color: text('color').notNull(),
  },
  (t) => [
    check('projects_name_nonblank', sql`length(trim(${t.name})) > 0`),
    check('projects_color_valid', sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
    uniqueIndex('projects_train_name_unique').on(
      t.trainId,
      sql`lower(trim(${t.name}))`,
    ),
    index('projects_train_idx').on(t.trainId),
  ],
);

export const featureKeySequences = pgTable(
  'feature_key_sequences',
  {
    trainId: text('train_id')
      .primaryKey()
      .references(() => trains.id, { onDelete: 'cascade' }),
    lastNumber: integer('last_number').notNull().default(0),
    createdAt,
    updatedAt,
    createdBy,
    updatedBy,
  },
  (t) => [
    check(
      'feature_key_sequences_last_number_nonnegative',
      sql`${t.lastNumber} >= 0`,
    ),
  ],
);

export const features = pgTable(
  'features',
  {
    ...auditColumns(),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    owningTeamId: text('owning_team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    piId: text('pi_id')
      .notNull()
      .references(() => pis.id, { onDelete: 'restrict' }),
    featureKey: text('feature_key').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    targetDate: text('target_date'),
    colorToken: text('color_token').$type<FeatureColorToken>().notNull(),
  },
  (t) => [
    check('features_key_nonblank', sql`length(trim(${t.featureKey})) > 0`),
    check('features_name_nonblank', sql`length(trim(${t.name})) > 0`),
    check(
      'features_target_date_valid',
      sql`${t.targetDate} is null or ${t.targetDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'features_color_token_valid',
      sql`${t.colorToken} in (${featureColors})`,
    ),
    uniqueIndex('features_train_key_unique').on(
      t.trainId,
      sql`lower(trim(${t.featureKey}))`,
    ),
    index('features_train_project_idx').on(t.trainId, t.projectId),
    index('features_train_team_idx').on(t.trainId, t.owningTeamId),
    index('features_train_pi_idx').on(t.trainId, t.piId),
  ],
);

export const featureEstimateRevisions = pgTable(
  'feature_estimate_revisions',
  {
    ...auditColumns(),
    featureId: text('feature_id')
      .notNull()
      .references(() => features.id, { onDelete: 'cascade' }),
    revisionNumber: integer('revision_number').notNull(),
    estimateValue: numeric('estimate_value', {
      precision: 10,
      scale: 2,
    }).notNull(),
    estimateUnit: text('estimate_unit', {
      enum: ['days', 'weeks', 'sp'],
    }).notNull(),
    note: text('note'),
  },
  (t) => [
    check(
      'feature_estimate_revisions_number_positive',
      sql`${t.revisionNumber} >= 1`,
    ),
    check(
      'feature_estimate_revisions_value_positive',
      sql`${t.estimateValue} > 0 and ${t.estimateValue} <> 'NaN'::numeric`,
    ),
    check(
      'feature_estimate_revisions_unit_valid',
      sql`${t.estimateUnit} in ('days', 'weeks', 'sp')`,
    ),
    uniqueIndex('feature_estimate_revisions_feature_rev_unique').on(
      t.featureId,
      t.revisionNumber,
    ),
    index('feature_estimate_revisions_feature_idx').on(t.featureId),
  ],
);

export const featureComments = pgTable(
  'feature_comments',
  {
    ...auditColumns(),
    featureId: text('feature_id')
      .notNull()
      .references(() => features.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
  },
  (t) => [
    check(
      'feature_comments_body_valid',
      sql`length(trim(${t.body})) > 0 and length(${t.body}) <= 4000`,
    ),
    index('feature_comments_feature_created_idx').on(
      t.featureId,
      t.createdAt,
      t.id,
    ),
  ],
);

const historyAudit = auditColumns();
export const featureHistoryEvents = pgTable(
  'feature_history_events',
  {
    id: historyAudit.id,
    featureId: text('feature_id')
      .notNull()
      .references(() => features.id, { onDelete: 'cascade' }),
    eventType: text('event_type', {
      enum: [
        'created',
        'target_date_changed',
        'project_changed',
        'pi_changed',
        'team_changed',
        'details_updated',
      ],
    }).notNull(),
    summary: text('summary').notNull(),
    payloadJson: jsonb('payload_json')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    recordedAt: timestamp('recorded_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    recordedBy: text('recorded_by').notNull().default('local:sm'),
  },
  (t) => [
    check(
      'feature_history_events_type_valid',
      sql`${t.eventType} in ('created','target_date_changed','project_changed','pi_changed','team_changed','details_updated')`,
    ),
    check(
      'feature_history_events_summary_valid',
      sql`length(trim(${t.summary})) > 0`,
    ),
    index('feature_history_events_feature_recorded_idx').on(
      t.featureId,
      t.recordedAt,
      t.id,
    ),
  ],
);
