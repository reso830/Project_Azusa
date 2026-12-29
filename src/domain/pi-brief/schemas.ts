import { z } from 'zod';
import { BacklogTimezoneSchema } from '../backlog/schemas';
import { ConfidenceCountsSchema } from './confidence';
import { RoamStatusSchema, RiskOutcomeSchema } from './risks';

const id = z.uuidv4();
const scope = { teamId: id, piId: id };
const expectedMutationVersion = z.int32().positive();
const confirmation = { confirmed: z.literal(true), expectedMutationVersion };
export const PiBriefQuerySchema = z.strictObject({
  ...scope,
  tz: BacklogTimezoneSchema.optional(),
});

const objective = z.strictObject({
  text: z.string().trim().min(1).max(280),
  commitment: z.enum(['committed', 'uncommitted']),
  bvPlanned: z.int().min(1).max(10),
  featureIds: z.array(id).optional(),
});
export const CreatePiObjectiveSchema = objective.extend(scope);
export const UpdatePiObjectiveSchema = objective
  .partial()
  .extend({ expectedMutationVersion })
  .refine(
    ({ text, commitment, bvPlanned, featureIds }) =>
      [text, commitment, bvPlanned, featureIds].some(
        (field) => field !== undefined,
      ),
    { message: 'Provide at least one objective field.' },
  );
export const DeletePiObjectiveSchema = z.strictObject({
  ...confirmation,
  expectedLinkedFeatureIds: z.array(id),
});

export const RecordConfidenceVoteSchema = z.strictObject({
  ...scope,
  counts: ConfidenceCountsSchema.refine(
    (counts) => Object.values(counts).some((n) => n > 0),
    { message: 'Enter at least one vote.' },
  ),
});
export const CreateVoteCommentSchema = z.strictObject({
  ...scope,
  text: z.string().trim().min(1).max(1000),
  score: z.int().min(1).max(5).nullish(),
});

export const RiskLinkSchema = z.strictObject({
  targetType: z.enum([
    'feature',
    'work_item',
    'internal_dependency',
    'external_dependency',
    'iteration',
  ]),
  targetId: id,
});
const risk = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).nullish(),
  roamStatus: RoamStatusSchema.optional(),
  ownerMemberId: id.nullish(),
  dueSprintId: id.nullish(),
  dueDate: z.iso.date().nullish(),
  planText: z.string().max(4000).nullish(),
  links: z.array(RiskLinkSchema).optional(),
});
function exclusiveDue({ dueDate, dueSprintId }: Partial<z.infer<typeof risk>>) {
  return dueDate == null || dueSprintId == null;
}
const dueError = 'Choose a Sprint or a date, not both.';
export const CreateRiskSchema = risk
  .extend(scope)
  .refine(exclusiveDue, dueError);
export const UpdateRiskSchema = risk
  .partial()
  .extend({
    expectedMutationVersion,
    outcome: RiskOutcomeSchema.nullish(),
    outcomeNote: z.string().max(500).nullish(),
  })
  .refine(exclusiveDue, dueError)
  .refine(
    (patch) =>
      Object.entries(patch).some(
        ([key, value]) =>
          key !== 'expectedMutationVersion' && value !== undefined,
      ),
    'Provide at least one risk field.',
  );
export const DeleteRiskSchema = z.strictObject(confirmation);
export const RiskLinkCandidatesQuerySchema = z.strictObject({
  ...scope,
  q: z.string().trim().optional(),
  kind: z
    .enum(['all', 'features', 'stories', 'dependencies', 'sprints'])
    .optional(),
});
