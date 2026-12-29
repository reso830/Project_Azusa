import { z } from 'zod';
import { BacklogTimezoneSchema } from '../backlog/schemas';
import { CARD_WIDTH, SPRINT_COL_WIDTH } from '../pi-board/fence';

const id = z.uuidv4();
const version = z.int32().positive();
const note = z.string().trim().max(2000).nullish();
const internalFields = {
  name: z.string().trim().min(1).max(160).nullish(),
  note,
};
const briefContext = z.strictObject({ teamId: id, piId: id }).optional();
const direction = z.enum(['predecessor', 'successor']);
const expectedEndpoints = {
  expectedFromWorkItemId: id,
  expectedToWorkItemId: id,
};
const confirmedDelete = {
  confirmed: z.literal(true),
  expectedLinkedRiskIds: z.array(id),
};
export const CreateInternalDependencySchema = z
  .strictObject({
    fromWorkItemId: id,
    toWorkItemId: id,
    ...internalFields,
    briefContext,
  })
  .refine((v) => v.fromWorkItemId !== v.toWorkItemId, {
    message: 'A work item cannot depend on itself.',
  });

export const UpdateInternalDependencySchema = z
  .strictObject({
    ...expectedEndpoints,
    fromWorkItemId: id.optional(),
    toWorkItemId: id.optional(),
    ...internalFields,
  })
  .refine(
    (v) =>
      v.fromWorkItemId !== undefined ||
      v.toWorkItemId !== undefined ||
      v.name !== undefined ||
      v.note !== undefined,
    { message: 'Provide an endpoint, name or note.' },
  );
export const DeleteInternalDependencySchema = z.strictObject({
  ...expectedEndpoints,
  ...confirmedDelete,
});

const search = {
  q: z.string().trim().optional(),
  tz: BacklogTimezoneSchema.optional(),
};
export const DependencyCandidatesQuerySchema = z.strictObject({
  ...search,
  workItemId: id.optional(),
  direction: z.enum(['needs', 'needed_by']).optional(),
  role: direction.optional(),
  excludeDependencyId: id.optional(),
  teamId: id.optional(),
  piId: id.optional(),
  limit: z
    .union([z.string().regex(/^\d+$/).transform(Number), z.number()])
    .pipe(z.int().min(1).max(50))
    .default(20),
});
export const ListExternalDependenciesQuerySchema = z.strictObject({
  ...search,
  trainId: id,
  direction: direction.optional(),
  workItemId: id.optional(),
});
const externalFields = {
  title: z.string().trim().min(1).max(160),
  provider: z.string().trim().min(1).max(120),
  contact: z.string().trim().max(200).nullish(),
  expectedDate: z.iso.date().nullish(),
  direction: direction.optional(),
  note,
};
export const CreateExternalDependencySchema = z
  .strictObject({
    ...externalFields,
    landingSprintId: id.nullish(),
    briefContext,
    trainId: id,
    piId: id.nullish(),
    boardTeamId: id.nullish(),
    workItemIds: z
      .array(id)
      .default([])
      .transform((ids) => [...new Set(ids)]),
  })
  .refine((v) => !v.boardTeamId || v.workItemIds.length > 0, {
    path: ['workItemIds'],
    message: 'Select a consuming work item.',
  });
function hasExternalChange(input: Record<string, unknown>) {
  return Object.entries(input).some(
    ([key, value]) =>
      key !== 'expectedMutationVersion' &&
      key !== 'expectedLinkedWorkItemIds' &&
      value !== undefined,
  );
}
const expectedLinkedWorkItemIds = z.array(id);
export const UpdateExternalDependencySchema = z
  .strictObject({ ...externalFields, status: z.enum(['upcoming', 'arrived']) })
  .partial()
  .extend({
    expectedMutationVersion: version,
    unlinkWorkItemIds: z.array(id).min(1).optional(),
    expectedLinkedWorkItemIds: expectedLinkedWorkItemIds.optional(),
  })
  .refine(hasExternalChange, 'Provide a field to update.');
export const LinkExternalDependencySchema = z
  .strictObject({
    workItemId: id,
    briefContext,
    flipDirectionConfirmed: z.boolean().optional(),
    expectedMutationVersion: version.optional(),
    expectedLinkedWorkItemIds: expectedLinkedWorkItemIds.optional(),
  })
  .refine(
    (v) =>
      !v.flipDirectionConfirmed ||
      (v.expectedMutationVersion !== undefined &&
        v.expectedLinkedWorkItemIds !== undefined),
    {
      message:
        'Confirm the current version and linked items before swapping direction.',
    },
  );
export const MoveExternalDependencySprintSchema = z.strictObject({
  teamId: id,
  piId: id,
  targetIterationId: id,
  xPx: z
    .int()
    .min(0)
    .max(SPRINT_COL_WIDTH - CARD_WIDTH),
  yPx: z.int32().nonnegative(),
  expectedMutationVersion: version,
});
export const DeleteExternalDependencySchema = z.strictObject({
  expectedMutationVersion: version,
  expectedLinkedWorkItemIds,
  ...confirmedDelete,
});
