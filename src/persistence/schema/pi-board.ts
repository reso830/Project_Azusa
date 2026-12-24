import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { auditColumns } from './common';
import { trains, teams, pis, iterations, members } from './organization';
import { categories } from './categories';

export const boardInstances = pgTable(
  'board_instances',
  {
    ...auditColumns(),
    viewType: text('view_type', {
      enum: ['team_pi_stories', 'team_pi_features'],
    }).notNull(),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'cascade' }),
    teamId: text('team_id').references(() => teams.id, { onDelete: 'cascade' }),
    piId: text('pi_id')
      .notNull()
      .references(() => pis.id, { onDelete: 'cascade' }),
  },
  (t) => [
    check(
      'board_instances_view_valid',
      sql`${t.viewType} in ('team_pi_stories','team_pi_features')`,
    ),
    check(
      'board_instances_team_required',
      sql`${t.viewType} not in ('team_pi_stories','team_pi_features') or ${t.teamId} is not null`,
    ),
    uniqueIndex('board_instances_team_view_pi_unique')
      .on(t.viewType, t.teamId, t.piId)
      .where(sql`${t.teamId} is not null`),
    index('board_instances_train_pi_idx').on(t.trainId, t.piId),
  ],
);

export const boardPlacements = pgTable(
  'board_placements',
  {
    ...auditColumns(),
    boardInstanceId: text('board_instance_id')
      .notNull()
      .references(() => boardInstances.id, { onDelete: 'cascade' }),
    subjectType: text('subject_type', {
      enum: [
        'work_item',
        'buffer',
        'feature',
        'external_dependency',
        'cross_team_mirror',
      ],
    }).notNull(),
    subjectId: text('subject_id').notNull(),
    visualLaneKey: text('visual_lane_key').notNull(),
    xPx: integer('x_px').notNull(),
    yPx: integer('y_px').notNull(),
  },
  (t) => [
    check(
      'board_placements_subject_valid',
      sql`${t.subjectType} in ('work_item','buffer','feature','external_dependency','cross_team_mirror')`,
    ),
    check(
      'board_placements_lane_nonempty',
      sql`length(trim(${t.visualLaneKey})) > 0`,
    ),
    check('board_placements_x_valid', sql`${t.xPx} between -232 and 1000`),
    check('board_placements_y_valid', sql`${t.yPx} >= 0`),
    uniqueIndex('board_placements_instance_subject_unique').on(
      t.boardInstanceId,
      t.subjectType,
      t.subjectId,
    ),
    index('board_placements_subject_lookup_idx').on(t.subjectType, t.subjectId),
    index('board_placements_lane_idx').on(t.visualLaneKey),
  ],
);

export const boardLaneLayouts = pgTable(
  'board_lane_layouts',
  {
    ...auditColumns(),
    boardInstanceId: text('board_instance_id')
      .notNull()
      .references(() => boardInstances.id, { onDelete: 'cascade' }),
    laneKey: text('lane_key').notNull(),
    heightPx: integer('height_px').notNull(),
  },
  (t) => [
    check(
      'board_lane_layouts_lane_nonempty',
      sql`length(trim(${t.laneKey})) > 0`,
    ),
    check(
      'board_lane_layouts_height_valid',
      sql`${t.heightPx} between 120 and 10000`,
    ),
    uniqueIndex('board_lane_layouts_instance_lane_unique').on(
      t.boardInstanceId,
      t.laneKey,
    ),
  ],
);

export const buffers = pgTable(
  'buffers',
  {
    ...auditColumns(),
    trainId: text('train_id')
      .notNull()
      .references(() => trains.id, { onDelete: 'restrict' }),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    iterationId: text('iteration_id')
      .notNull()
      .references(() => iterations.id, { onDelete: 'restrict' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    holderMemberId: text('holder_member_id').references(() => members.id, {
      onDelete: 'restrict',
    }),
    sizeSp: integer('size_sp').notNull(),
    title: text('title').notNull(),
    note: text('note'),
    status: text('status', { enum: ['reserved', 'released'] })
      .notNull()
      .default('reserved'),
    mutationVersion: integer('mutation_version').notNull().default(1),
  },
  (t) => [
    check('buffers_size_valid', sql`${t.sizeSp} between 1 and 1000`),
    check(
      'buffers_title_valid',
      sql`length(trim(${t.title})) > 0 and length(${t.title}) <= 160`,
    ),
    check(
      'buffers_note_valid',
      sql`${t.note} is null or length(${t.note}) <= 2000`,
    ),
    check('buffers_status_valid', sql`${t.status} in ('reserved','released')`),
    check('buffers_version_valid', sql`${t.mutationVersion} >= 1`),
    index('buffers_team_iteration_idx').on(t.teamId, t.iterationId),
    index('buffers_train_idx').on(t.trainId),
  ],
);
