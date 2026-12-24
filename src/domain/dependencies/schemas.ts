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
export const CreateInternalDependencySchema = z
  .strictObject({ fromWorkItemId: id, toWorkItemId: id, ...internalFields })
  .refine((v) => v.fromWorkItemId !== v.toWorkItemId, {
    message: 'A work item cannot depend on itself.',
  });
export const UpdateInternalDependencySchema = z
  .strictObject(internalFields)
  .refine((v) => v.name !== undefined || v.note !== undefined, {
    message: 'Provide a name or note.',
  });

const search = {
  q: z.string().trim().optional(),
  tz: BacklogTimezoneSchema.optional(),
};
export const DependencyCandidatesQuerySchema = z.strictObject({
  ...search,
  workItemId: id,
  direction: z.enum(['needs', 'needed_by']),
  limit: z
    .union([z.string().regex(/^\d+$/).transform(Number), z.number()])
    .pipe(z.int().min(1).max(50))
    .default(20),
});
export const ListExternalDependenciesQuerySchema = z.strictObject({
  ...search,
  trainId: id,
  workItemId: id.optional(),
});
const externalFields = {
  title: z.string().trim().min(1).max(160),
  provider: z.string().trim().min(1).max(120),
  contact: z.string().trim().max(200).nullish(),
  expectedDate: z.iso.date().nullish(),
  landingSprintId: id.nullish(),
  note,
};
export const CreateExternalDependencySchema = z
  .strictObject({
    ...externalFields,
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
export const UpdateExternalDependencySchema = z
  .strictObject({ ...externalFields, status: z.enum(['upcoming', 'arrived']) })
  .partial()
  .extend({ expectedMutationVersion: version })
  .refine(
    (input) =>
      Object.entries(input).some(
        ([key, value]) =>
          key !== 'expectedMutationVersion' && value !== undefined,
      ),
    { message: 'Provide a field to update.' },
  );
export const LinkExternalDependencySchema = z.strictObject({ workItemId: id });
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
  expectedLinkedWorkItemIds: z.array(id),
  confirmed: z.literal(true),
});
