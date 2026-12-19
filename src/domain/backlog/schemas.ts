import { z } from 'zod';
import { resolveSupportedTimeZone } from '../calendar/iso-week';
import { WORK_ITEM_TYPES } from '../work-items/constants';

const uuid = z.uuidv4();
const version = z.int().nonnegative();
export const BacklogTimezoneSchema = z.string().transform((value, context) => {
  const timeZone = resolveSupportedTimeZone(value);
  if (!timeZone) {
    context.addIssue({ code: 'custom', message: 'Expected an IANA timezone.' });
    return z.NEVER;
  }
  return timeZone;
});

export const GetBacklogQuerySchema = z.strictObject({
  teamId: uuid,
  piId: uuid.optional(),
  tz: BacklogTimezoneSchema.optional(),
  search: z.string().trim().optional(),
  type: z.enum(WORK_ITEM_TYPES).optional(),
  featureId: z.union([uuid, z.literal('none')]).optional(),
  ownerId: z.union([uuid, z.literal('unassigned')]).optional(),
  stateId: uuid.optional(),
  blockedOnly: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

const anchorFields = {
  anchorItemId: uuid,
  expectedAnchorMutationVersion: version,
};
const placement = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('end') }),
  z.strictObject({ mode: z.literal('before'), ...anchorFields }),
  z.strictObject({ mode: z.literal('after'), ...anchorFields }),
]);

export const MoveBacklogItemSchema = z
  .strictObject({
    workItemId: uuid,
    teamId: uuid,
    piId: uuid.nullish(),
    tz: BacklogTimezoneSchema.optional(),
    expectedMutationVersion: version,
    targetSprintId: uuid.nullable(),
    placement,
  })
  .refine(
    (move) =>
      move.placement.mode === 'end' ||
      move.placement.anchorItemId !== move.workItemId,
    {
      path: ['placement', 'anchorItemId'],
      message: 'Cannot anchor a work item to itself.',
    },
  );

export type GetBacklogQuery = z.infer<typeof GetBacklogQuerySchema>;
export type MoveBacklogItem = z.infer<typeof MoveBacklogItemSchema>;
export type BacklogPlacement = MoveBacklogItem['placement'];
