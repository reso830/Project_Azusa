import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import {
  CHECKLIST_KINDS,
  CHECKLIST_STATUSES,
  TEMPLATE_CHECKLIST_KINDS,
} from '../../domain/work-items/checklists';
import {
  APPROVED_STORY_POINTS,
  BUG_ENVIRONMENTS,
  BUG_ROOT_CAUSE_TYPES,
  BUG_SEVERITIES,
  COMMITMENT_TYPES,
  WORK_ITEM_LAYOUTS,
  WORK_ITEM_TYPES,
  type BugRootCauseType,
  type BugSeverity,
  type RemovedReason,
  type StoryPoints,
} from '../../domain/work-items/constants';
import type { WorkItemHistoryEntry } from '../../domain/work-items/read-models';
import { milestones } from './calendar';
import { categories } from './categories';
import { auditColumns } from './common';
import { iterations, members, pis, teams, trains } from './organization';
import { features, projects } from './registry';
import { workflowStates } from './workflows';

const { id, createdAt, createdBy, updatedAt, updatedBy } = auditColumns();
const storyPointScale = sql.raw(APPROVED_STORY_POINTS.join(', '));
const bugSeverities = Object.keys(BUG_SEVERITIES) as BugSeverity[];
const bugRootCauseTypes = Object.keys(
  BUG_ROOT_CAUSE_TYPES,
) as BugRootCauseType[];
const checklistSources = ['template', 'custom'] as const;

function textValues(values: readonly string[]) {
  return sql.join(
    values.map((value) => sql.raw(`'${value}'`)),
    sql`, `,
  );
}

export const workItemKeySequences = pgTable(
  'work_item_key_sequences',
  {
    scope: text('scope', { enum: ['global'] }).primaryKey(),
    lastNumber: integer('last_number').notNull().default(0),
    createdAt,
    createdBy,
    updatedAt,
    updatedBy,
  },
  (t) => [
    check('work_item_key_sequences_scope_valid', sql`${t.scope} = 'global'`),
    check(
      'work_item_key_sequences_last_number_nonnegative',
      sql`${t.lastNumber} >= 0`,
    ),
  ],
);

export const workItems = pgTable(
  'work_items',
  {
    ...auditColumns(),
    workItemKey: text('work_item_key').notNull().unique(),
    itemType: text('item_type', { enum: WORK_ITEM_TYPES }).notNull(),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    featureId: text('feature_id').references(() => features.id, {
      onDelete: 'restrict',
    }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    piId: text('pi_id').references(() => pis.id, { onDelete: 'restrict' }),
    sprintId: text('sprint_id').references(() => iterations.id, {
      onDelete: 'restrict',
    }),
    ownerId: text('owner_id').references(() => members.id, {
      onDelete: 'restrict',
    }),
    sizeSp: integer('size_sp').$type<StoryPoints>(),
    stateId: text('state_id').references(() => workflowStates.id, {
      onDelete: 'restrict',
    }),
    isRemoved: boolean('is_removed').notNull().default(false),
    removedReason: text('removed_reason').$type<RemovedReason>(),
    removedNote: text('removed_note'),
    commitmentType: text('commitment_type', { enum: COMMITMENT_TYPES })
      .notNull()
      .default('committed'),
    stretchReason: text('stretch_reason'),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    userStoryAsA: text('user_story_as_a'),
    userStoryIWant: text('user_story_i_want'),
    userStorySoThat: text('user_story_so_that'),
    bugSeverity: text('bug_severity').$type<BugSeverity>(),
    bugEnvironment: text('bug_environment', { enum: BUG_ENVIRONMENTS }),
    bugVersion: text('bug_version'),
    bugDeviceOs: text('bug_device_os'),
    bugExpectedResult: text('bug_expected_result'),
    bugActualResult: text('bug_actual_result'),
    bugRootCauseType: text('bug_root_cause_type').$type<BugRootCauseType>(),
    bugRootCause: text('bug_root_cause'),
    targetDate: text('target_date'),
    milestoneId: text('milestone_id').references(() => milestones.id, {
      onDelete: 'restrict',
    }),
    isBlocked: boolean('is_blocked').notNull().default(false),
    blockedReason: text('blocked_reason'),
    relatedSourceItemId: text('related_source_item_id'),
    createdByDuplicate: boolean('created_by_duplicate')
      .notNull()
      .default(false),
    mutationVersion: integer('mutation_version').notNull().default(0),
    backlogRank: integer('backlog_rank').notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.relatedSourceItemId],
      foreignColumns: [t.id],
    }).onDelete('set null'),
    check('work_items_key_valid', sql`${t.workItemKey} ~ '^WI-[1-9][0-9]*$'`),
    check(
      'work_items_type_valid',
      sql`${t.itemType} in (${textValues(WORK_ITEM_TYPES)})`,
    ),
    check(
      'work_items_size_sp_valid',
      sql`${t.sizeSp} is null or ${t.sizeSp} in (${storyPointScale})`,
    ),
    check(
      'work_items_commitment_type_valid',
      sql`${t.commitmentType} in (${textValues(COMMITMENT_TYPES)})`,
    ),
    check('work_items_title_nonblank', sql`length(trim(${t.title})) > 0`),
    check(
      'work_items_bug_severity_valid',
      sql`${t.bugSeverity} is null or ${t.bugSeverity} in (${textValues(bugSeverities)})`,
    ),
    check(
      'work_items_bug_environment_valid',
      sql`${t.bugEnvironment} is null or ${t.bugEnvironment} in (${textValues(BUG_ENVIRONMENTS)})`,
    ),
    check(
      'work_items_bug_root_cause_type_valid',
      sql`${t.bugRootCauseType} is null or ${t.bugRootCauseType} in (${textValues(bugRootCauseTypes)})`,
    ),
    check(
      'work_items_target_date_valid',
      sql`${t.targetDate} is null or ${t.targetDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'work_items_mutation_version_nonnegative',
      sql`${t.mutationVersion} >= 0`,
    ),
    check(
      'work_items_removed_state_valid',
      sql`(
      ${t.isRemoved} = false and ${t.stateId} is not null and ${t.removedReason} is null and ${t.removedNote} is null
    ) or (
      ${t.isRemoved} = true and ${t.stateId} is null and ${t.removedReason} is not null and length(trim(${t.removedReason})) > 0
    )`,
    ),
    check(
      'work_items_sprint_requires_pi',
      sql`${t.sprintId} is null or ${t.piId} is not null`,
    ),
    check(
      'work_items_story_excludes_bug_fields',
      sql`${t.itemType} = 'bug' or (
      ${t.bugSeverity} is null and ${t.bugEnvironment} is null and ${t.bugVersion} is null
      and ${t.bugDeviceOs} is null and ${t.bugExpectedResult} is null and ${t.bugActualResult} is null
      and ${t.bugRootCauseType} is null and ${t.bugRootCause} is null
    )`,
    ),
    check(
      'work_items_bug_excludes_story_fields',
      sql`${t.itemType} = 'story' or (
      ${t.userStoryAsA} is null and ${t.userStoryIWant} is null and ${t.userStorySoThat} is null
    )`,
    ),
    index('work_items_train_team_idx').on(t.trainId, t.teamId),
    index('work_items_project_idx').on(t.projectId),
    index('work_items_feature_idx').on(t.featureId),
    index('work_items_sprint_idx').on(t.sprintId),
    index('work_items_state_idx').on(t.stateId),
    index('work_items_removed_updated_idx').on(t.isRemoved, t.updatedAt),
    uniqueIndex('work_items_team_backlog_rank_unique').on(
      t.teamId,
      t.backlogRank,
    ),
    index('work_items_team_active_rank_idx').on(
      t.teamId,
      t.isRemoved,
      t.backlogRank,
    ),
  ],
);

export const workItemReproSteps = pgTable(
  'work_item_repro_steps',
  {
    ...auditColumns(),
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    stepText: text('step_text').notNull(),
  },
  (t) => [
    check('work_item_repro_steps_sort_nonnegative', sql`${t.sortOrder} >= 0`),
    check(
      'work_item_repro_steps_text_nonblank',
      sql`length(trim(${t.stepText})) > 0`,
    ),
    index('work_item_repro_steps_item_sort_idx').on(t.workItemId, t.sortOrder),
  ],
);

export const workItemChecklistTemplates = pgTable(
  'work_item_checklist_templates',
  {
    ...auditColumns(),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    layoutKind: text('layout_kind', { enum: WORK_ITEM_LAYOUTS }).notNull(),
    checklistKind: text('checklist_kind', {
      enum: TEMPLATE_CHECKLIST_KINDS,
    }).notNull(),
    sortOrder: integer('sort_order').notNull(),
    label: text('label').notNull(),
  },
  (t) => [
    check(
      'work_item_checklist_templates_layout_valid',
      sql`${t.layoutKind} in (${textValues(WORK_ITEM_LAYOUTS)})`,
    ),
    check(
      'work_item_checklist_templates_kind_valid',
      sql`${t.checklistKind} in (${textValues(TEMPLATE_CHECKLIST_KINDS)})`,
    ),
    check(
      'work_item_checklist_templates_light_story_no_dor',
      sql`not (${t.layoutKind} = 'light_story' and ${t.checklistKind} = 'dor')`,
    ),
    check(
      'work_item_checklist_templates_sort_nonnegative',
      sql`${t.sortOrder} >= 0`,
    ),
    check(
      'work_item_checklist_templates_label_nonblank',
      sql`length(trim(${t.label})) > 0`,
    ),
    index('work_item_checklist_templates_team_layout_sort_idx').on(
      t.teamId,
      t.layoutKind,
      t.checklistKind,
      t.sortOrder,
    ),
  ],
);

export const workItemChecklistItems = pgTable(
  'work_item_checklist_items',
  {
    ...auditColumns(),
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    checklistKind: text('checklist_kind', { enum: CHECKLIST_KINDS }).notNull(),
    source: text('source', { enum: checklistSources }).notNull(),
    sortOrder: integer('sort_order').notNull(),
    label: text('label').notNull(),
    status: text('status', { enum: CHECKLIST_STATUSES })
      .notNull()
      .default('not_done'),
  },
  (t) => [
    check(
      'work_item_checklist_items_kind_valid',
      sql`${t.checklistKind} in (${textValues(CHECKLIST_KINDS)})`,
    ),
    check(
      'work_item_checklist_items_source_valid',
      sql`${t.source} in (${textValues(checklistSources)})`,
    ),
    check(
      'work_item_checklist_items_sort_nonnegative',
      sql`${t.sortOrder} >= 0`,
    ),
    check(
      'work_item_checklist_items_label_nonblank',
      sql`length(trim(${t.label})) > 0`,
    ),
    check(
      'work_item_checklist_items_status_valid',
      sql`${t.status} in (${textValues(CHECKLIST_STATUSES)})`,
    ),
    index('work_item_checklist_items_item_kind_sort_idx').on(
      t.workItemId,
      t.checklistKind,
      t.sortOrder,
    ),
  ],
);

export const tags = pgTable(
  'tags',
  { ...auditColumns(), name: text('name').notNull().unique() },
  (t) => [
    check(
      'tags_name_normalized',
      sql`length(${t.name}) between 1 and 48 and ${t.name} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
  ],
);

export const workItemTags = pgTable(
  'work_item_tags',
  {
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'restrict' }),
    createdAt,
    createdBy,
  },
  (t) => [
    primaryKey({ columns: [t.workItemId, t.tagId] }),
    index('work_item_tags_tag_idx').on(t.tagId),
  ],
);

export const workItemComments = pgTable(
  'work_item_comments',
  {
    ...auditColumns(),
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
  },
  (t) => [
    check('work_item_comments_body_nonblank', sql`length(trim(${t.body})) > 0`),
    index('work_item_comments_item_created_idx').on(t.workItemId, t.createdAt),
  ],
);

export const workItemStateChanges = pgTable(
  'work_item_state_changes',
  {
    id,
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    fromStateId: text('from_state_id').references(() => workflowStates.id, {
      onDelete: 'restrict',
    }),
    fromIsRemoved: boolean('from_is_removed').notNull().default(false),
    toStateId: text('to_state_id').references(() => workflowStates.id, {
      onDelete: 'restrict',
    }),
    toIsRemoved: boolean('to_is_removed').notNull().default(false),
    reason: text('reason'),
    note: text('note'),
    changedAt: timestamp('changed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    changedBy: text('changed_by').notNull(),
  },
  (t) => [
    check(
      'work_item_state_changes_to_state_valid',
      sql`(${t.toIsRemoved} = false and ${t.toStateId} is not null) or (${t.toIsRemoved} = true and ${t.toStateId} is null)`,
    ),
    check(
      'work_item_state_changes_from_state_valid',
      sql`not (${t.fromIsRemoved} = true and ${t.fromStateId} is not null)`,
    ),
    index('work_item_state_changes_item_changed_idx').on(
      t.workItemId,
      t.changedAt,
    ),
  ],
);

export const workItemTeamChanges = pgTable(
  'work_item_team_changes',
  {
    id,
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    fromTrainId: text('from_train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    fromTeamId: text('from_team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    toTrainId: text('to_train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    toTeamId: text('to_team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    fromProjectId: text('from_project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    toProjectId: text('to_project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    clearedFeatureKey: text('cleared_feature_key'),
    clearedFeatureName: text('cleared_feature_name'),
    changedAt: timestamp('changed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    changedBy: text('changed_by').notNull(),
  },
  (t) => [
    index('work_item_team_changes_item_changed_idx').on(
      t.workItemId,
      t.changedAt,
    ),
  ],
);

export const workItemHistoryEvents = pgTable(
  'work_item_history_events',
  {
    id,
    workItemId: text('work_item_id')
      .notNull()
      .references(() => workItems.id, { onDelete: 'cascade' }),
    eventType: text('event_type')
      .$type<WorkItemHistoryEntry['eventType']>()
      .notNull(),
    summary: text('summary').notNull(),
    payloadJson: jsonb('payload_json')
      .$type<WorkItemHistoryEntry['payloadJson']>()
      .notNull()
      .default({}),
    recordedAt: timestamp('recorded_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    recordedBy: text('recorded_by').notNull(),
  },
  (t) => [
    index('work_item_history_events_item_recorded_idx').on(
      t.workItemId,
      t.recordedAt.desc(),
    ),
  ],
);
