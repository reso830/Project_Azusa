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
import { iterations, members, pis, teams, trains } from './organization';
import { features } from './registry';

function teamPiScope(onDelete: 'restrict' | 'cascade' = 'restrict') {
  return {
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete }),
    piId: text('pi_id')
      .notNull()
      .references(() => pis.id, { onDelete }),
  };
}

function creationColumns() {
  const { createdAt, createdBy } = auditColumns();
  return { createdAt, createdBy };
}

export const piObjectives = pgTable(
  'pi_objectives',
  {
    ...auditColumns(),
    ...teamPiScope(),
    text: text('text').notNull(),
    commitment: text('commitment', {
      enum: ['committed', 'uncommitted'],
    }).notNull(),
    bvPlanned: integer('bv_planned').notNull(),
    bvActual: integer('bv_actual'),
    scoredBy: text('scored_by'),
    sortOrder: integer('sort_order').notNull().default(0),
    mutationVersion: integer('mutation_version').notNull().default(1),
  },
  (t) => [
    check(
      'pi_objectives_text_valid',
      sql`length(trim(${t.text})) > 0 and length(${t.text}) <= 280`,
    ),
    check(
      'pi_objectives_commitment_valid',
      sql`${t.commitment} in ('committed','uncommitted')`,
    ),
    check(
      'pi_objectives_bv_planned_valid',
      sql`${t.bvPlanned} between 1 and 10`,
    ),
    check('pi_objectives_bv_actual_valid', sql`${t.bvActual} between 0 and 10`),
    check(
      'pi_objectives_scored_by_valid',
      sql`length(trim(${t.scoredBy})) > 0`,
    ),
    check('pi_objectives_sort_order_valid', sql`${t.sortOrder} >= 0`),
    check('pi_objectives_version_valid', sql`${t.mutationVersion} >= 1`),
    index('pi_objectives_team_pi_order_idx').on(
      t.teamId,
      t.piId,
      t.sortOrder,
      t.createdAt,
    ),
  ],
);

export const piObjectiveFeatures = pgTable(
  'pi_objective_features',
  {
    objectiveId: text('objective_id')
      .notNull()
      .references(() => piObjectives.id, { onDelete: 'cascade' }),
    featureId: text('feature_id')
      .notNull()
      .references(() => features.id, { onDelete: 'cascade' }),
    ...creationColumns(),
  },
  (t) => [
    primaryKey({ columns: [t.objectiveId, t.featureId] }),
    index('pi_objective_features_feature_idx').on(t.featureId),
  ],
);

// Vote tallies and comments must not persist actor identity.
function anonymousVoteScope() {
  return {
    id: auditColumns().id,
    ...teamPiScope(),
    step: text('step', { enum: ['draft', 'final'] })
      .notNull()
      .default('draft'),
  };
}

export const confidenceVotes = pgTable(
  'confidence_votes',
  {
    ...anonymousVoteScope(),
    count1: integer('count_1').notNull(),
    count2: integer('count_2').notNull(),
    count3: integer('count_3').notNull(),
    count4: integer('count_4').notNull(),
    count5: integer('count_5').notNull(),
    isCurrent: boolean('is_current').notNull().default(true),
    recordedAt: timestamp('recorded_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check('confidence_votes_step_valid', sql`${t.step} in ('draft','final')`),
    check(
      'confidence_votes_counts_valid',
      sql`least(${t.count1},${t.count2},${t.count3},${t.count4},${t.count5}) >= 0`,
    ),
    uniqueIndex('confidence_votes_current_unique')
      .on(t.teamId, t.piId, t.step)
      .where(sql`${t.isCurrent} = true`),
    index('confidence_votes_history_idx').on(
      t.teamId,
      t.piId,
      t.step,
      t.recordedAt.desc(),
    ),
  ],
);

export const voteComments = pgTable(
  'vote_comments',
  {
    ...anonymousVoteScope(),
    score: integer('score'),
    text: text('text').notNull(),
    createdAt: auditColumns().createdAt,
  },
  (t) => [
    check('vote_comments_step_valid', sql`${t.step} in ('draft','final')`),
    check('vote_comments_score_valid', sql`${t.score} between 1 and 5`),
    check(
      'vote_comments_text_valid',
      sql`length(trim(${t.text})) > 0 and length(${t.text}) <= 1000`,
    ),
    index('vote_comments_scope_idx').on(
      t.teamId,
      t.piId,
      t.step,
      t.createdAt,
      t.id,
    ),
  ],
);

export const riskKeyCounters = pgTable(
  'risk_key_counters',
  {
    ...teamPiScope('cascade'),
    nextNumber: integer('next_number').notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.teamId, t.piId] }),
    check('risk_key_counters_next_number_valid', sql`${t.nextNumber} >= 1`),
  ],
);

export const risks = pgTable(
  'risks',
  {
    ...auditColumns(),
    scopeType: text('scope_type', { enum: ['team', 'art'] })
      .notNull()
      .default('team'),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    teamId: text('team_id').references(() => teams.id, {
      onDelete: 'restrict',
    }),
    piId: text('pi_id')
      .notNull()
      .references(() => pis.id, { onDelete: 'restrict' }),
    riskKey: text('risk_key').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    roamStatus: text('roam_status', {
      enum: ['unroamed', 'resolved', 'owned', 'accepted', 'mitigated'],
    })
      .notNull()
      .default('unroamed'),
    ownerMemberId: text('owner_member_id').references(() => members.id, {
      onDelete: 'set null',
    }),
    dueSprintId: text('due_sprint_id').references(() => iterations.id, {
      onDelete: 'restrict',
    }),
    dueDate: text('due_date'),
    planText: text('plan_text'),
    outcome: text('outcome', { enum: ['avoided', 'happened'] }),
    outcomeNote: text('outcome_note'),
    mutationVersion: integer('mutation_version').notNull().default(1),
  },
  (t) => [
    check(
      'risks_scope_team_valid',
      sql`(${t.scopeType} = 'team' and ${t.teamId} is not null) or (${t.scopeType} = 'art' and ${t.teamId} is null)`,
    ),
    check('risks_key_valid', sql`${t.riskKey} ~ '^R-[0-9]{2,}$'`),
    check(
      'risks_title_valid',
      sql`length(trim(${t.title})) > 0 and length(${t.title}) <= 200`,
    ),
    check('risks_description_valid', sql`length(${t.description}) <= 4000`),
    check(
      'risks_roam_status_valid',
      sql`${t.roamStatus} in ('unroamed','resolved','owned','accepted','mitigated')`,
    ),
    check(
      'risks_due_date_valid',
      sql`${t.dueDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'risks_due_exclusive',
      sql`${t.dueSprintId} is null or ${t.dueDate} is null`,
    ),
    check('risks_plan_text_valid', sql`length(${t.planText}) <= 4000`),
    check('risks_outcome_valid', sql`${t.outcome} in ('avoided','happened')`),
    check('risks_outcome_note_valid', sql`length(${t.outcomeNote}) <= 500`),
    check('risks_version_valid', sql`${t.mutationVersion} >= 1`),
    uniqueIndex('risks_team_pi_key_unique')
      .on(t.teamId, t.piId, t.riskKey)
      .where(sql`${t.scopeType} = 'team'`),
    index('risks_team_pi_created_idx').on(t.teamId, t.piId, t.createdAt, t.id),
    index('risks_owner_idx').on(t.ownerMemberId),
    index('risks_due_sprint_idx').on(t.dueSprintId),
  ],
);

function riskChildColumns() {
  return {
    id: auditColumns().id,
    riskId: text('risk_id')
      .notNull()
      .references(() => risks.id, { onDelete: 'cascade' }),
    ...creationColumns(),
  };
}

export const riskLinks = pgTable(
  'risk_links',
  {
    ...riskChildColumns(),
    targetType: text('target_type', {
      enum: [
        'feature',
        'work_item',
        'internal_dependency',
        'external_dependency',
        'iteration',
      ],
    }).notNull(),
    targetId: text('target_id').notNull(),
  },
  (t) => [
    check(
      'risk_links_target_type_valid',
      sql`${t.targetType} in ('feature','work_item','internal_dependency','external_dependency','iteration')`,
    ),
    uniqueIndex('risk_links_unique').on(t.riskId, t.targetType, t.targetId),
    index('risk_links_target_idx').on(t.targetType, t.targetId),
  ],
);

export const riskHistoryEvents = pgTable(
  'risk_history_events',
  {
    ...riskChildColumns(),
    eventType: text('event_type', {
      enum: [
        'created',
        'roam_changed',
        'owner_changed',
        'due_changed',
        'plan_changed',
        'outcome_changed',
        'links_changed',
        'details_updated',
      ],
    }).notNull(),
    summary: text('summary').notNull(),
    payloadJson: text('payload_json'),
  },
  (t) => [
    check(
      'risk_history_events_type_valid',
      sql`${t.eventType} in ('created','roam_changed','owner_changed','due_changed','plan_changed','outcome_changed','links_changed','details_updated')`,
    ),
    check(
      'risk_history_events_summary_valid',
      sql`length(trim(${t.summary})) > 0`,
    ),
    index('risk_history_events_risk_idx').on(
      t.riskId,
      t.createdAt.desc(),
      t.id.desc(),
    ),
  ],
);
