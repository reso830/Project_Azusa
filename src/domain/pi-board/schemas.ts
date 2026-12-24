import { z } from 'zod';
import { BacklogTimezoneSchema } from '../backlog/schemas';
import { TEAM_BUFFERS_LANE, EXTERNAL_DEPENDENCIES_LANE } from './buffers';
import { CARD_WIDTH, SPRINT_COL_WIDTH } from './fence';

const uuid = z.uuidv4();
const scope = { teamId: uuid, piId: uuid };
const view = z.enum(['stories', 'features']);
const lane = z.union([uuid, z.literal(TEAM_BUFFERS_LANE)]);
const coordinates = {
  xPx: z.int().min(-CARD_WIDTH).max(1000),
  yPx: z.int32().nonnegative(),
};
const version = z.int32().positive();

export const GetPiBoardQuerySchema = z.strictObject({
  ...scope,
  view: view.default('stories'),
  tz: BacklogTimezoneSchema.optional(),
});
const subject = { ...scope, subjectId: uuid, ...coordinates };
export const SaveBoardPlacementSchema = z.discriminatedUnion('subjectType', [
  z.strictObject({
    ...subject,
    view: z.literal('stories'),
    subjectType: z.literal('external_dependency'),
    visualLaneKey: z.literal(EXTERNAL_DEPENDENCIES_LANE),
    iterationId: uuid,
    xPx: z
      .int()
      .min(0)
      .max(SPRINT_COL_WIDTH - CARD_WIDTH),
  }),
  z.strictObject({
    ...subject,
    view: z.literal('stories'),
    subjectType: z.literal('cross_team_mirror'),
    visualLaneKey: z.literal(EXTERNAL_DEPENDENCIES_LANE),
    iterationId: uuid.optional(),
  }),
  z.strictObject({
    ...subject,
    view: z.literal('stories'),
    subjectType: z.literal('work_item'),
    visualLaneKey: uuid,
  }),
  z.strictObject({
    ...subject,
    view: z.literal('stories'),
    subjectType: z.literal('buffer'),
    visualLaneKey: lane,
  }),
  z.strictObject({
    ...subject,
    view: z.literal('features'),
    subjectType: z.literal('feature'),
    visualLaneKey: uuid,
    xPx: z.literal(0),
  }),
]);
const laneHeight = { ...scope, heightPx: z.int().min(120).max(10000) };
export const SaveLaneHeightSchema = z.discriminatedUnion('view', [
  z
    .strictObject({
      ...laneHeight,
      view: z.literal('stories'),
      laneKey: lane.or(z.literal(EXTERNAL_DEPENDENCIES_LANE)),
    })
    .refine(
      (v) => v.laneKey !== EXTERNAL_DEPENDENCIES_LANE || v.heightPx >= 200,
    ),
  z.strictObject({ ...laneHeight, view: z.literal('features'), laneKey: uuid }),
]);
export const DropBoardWorkItemSchema = z.strictObject({
  ...scope,
  ...coordinates,
  workItemId: uuid,
  expectedMutationVersion: z.int32().nonnegative(),
  action: z.enum(['move', 'make_stretch', 'commit']),
  targetSprintId: uuid,
});

const metadata = {
  categoryId: uuid,
  holderMemberId: uuid.nullish(),
  sizeSp: z.int().min(1).max(1000),
  title: z.string().trim().min(1).max(160),
  note: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((note) => (note === '' ? null : note)),
};
export const CreateBufferSchema = z.strictObject({
  ...scope,
  ...metadata,
  iterationId: uuid,
  visualLaneKey: lane.optional(),
});
export const UpdateBufferSchema = z
  .strictObject(metadata)
  .partial()
  .extend({ expectedMutationVersion: version })
  .refine(
    (patch) =>
      Object.entries(patch).some(
        ([key, value]) =>
          key !== 'expectedMutationVersion' && value !== undefined,
      ),
    'Provide a Buffer field to update',
  );
export const MoveBufferSprintSchema = z.strictObject({
  ...scope,
  ...coordinates,
  expectedMutationVersion: version,
  targetIterationId: uuid,
  visualLaneKey: lane,
});
export const DeleteBufferQuerySchema = z.strictObject({
  expectedMutationVersion: z.union([
    version,
    z
      .string()
      .regex(/^[1-9]\d*$/)
      .transform(Number)
      .pipe(version),
  ]),
});
