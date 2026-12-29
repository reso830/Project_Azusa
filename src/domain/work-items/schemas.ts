import { z } from 'zod';
import {
  APPROVED_STORY_POINTS,
  BUG_ENVIRONMENTS,
  BUG_REMOVED_REASONS,
  BUG_ROOT_CAUSE_TYPES,
  BUG_SEVERITIES,
  F007_COMMITMENT_TYPES,
  STORY_REMOVED_REASONS,
  WORK_ITEM_LAYOUTS,
  WORK_ITEM_TYPES,
  type BugRootCauseType,
  type BugSeverity,
} from './constants';
import {
  CHECKLIST_KINDS,
  CHECKLIST_STATUSES,
  TEMPLATE_CHECKLIST_KINDS,
} from './checklists';
import { normalizeTagName } from './tags';

const uuid = z.uuidv4();
const nonblank = z.string().trim().min(1);
const optionalText = z.string().nullish();
const sortOrder = z.number().int().nonnegative();

const tagName = z.string().transform((value, ctx) => {
  const normalized = normalizeTagName(value);
  if (normalized === null) {
    ctx.addIssue({
      code: 'custom',
      message:
        'Use a Tag name of 1–48 characters with letters, digits, or hyphens after normalization.',
    });
    return z.NEVER;
  }
  return normalized;
});

export const ListWorkItemsQuerySchema = z.strictObject({
  q: z.string().trim().optional(),
  trainId: uuid.optional(),
  teamId: uuid.optional(),
  projectId: uuid.optional(),
  featureId: uuid.optional(),
  itemType: z.enum(WORK_ITEM_TYPES).optional(),
  stateId: uuid.optional(),
  includeRemoved: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

const userStory = z.strictObject({
  asA: optionalText,
  iWant: optionalText,
  soThat: optionalText,
});
const bugFields = z.strictObject({
  severity: z.enum(Object.keys(BUG_SEVERITIES) as BugSeverity[]).nullish(),
  environment: z.enum(BUG_ENVIRONMENTS).nullish(),
  version: optionalText,
  deviceOs: optionalText,
  expectedResult: optionalText,
  actualResult: optionalText,
  rootCauseType: z
    .enum(Object.keys(BUG_ROOT_CAUSE_TYPES) as BugRootCauseType[])
    .nullish(),
  rootCause: optionalText,
});

const editFields = {
  projectId: uuid,
  categoryId: uuid,
  title: nonblank,
  featureId: uuid.nullish(),
  piId: uuid.nullish(),
  sprintId: uuid.nullish(),
  ownerId: uuid.nullish(),
  sizeSp: z.literal(APPROVED_STORY_POINTS).nullish(),
  commitmentType: z.enum(F007_COMMITMENT_TYPES).optional(),
  stretchReason: optionalText,
  description: z.string().optional(),
  targetDate: z.iso.date().nullish(),
  milestoneId: uuid.nullish(),
  isBlocked: z.boolean().optional(),
  blockedReason: optionalText,
};

export const CreateWorkItemSchema = z.strictObject({
  ...editFields,
  teamId: uuid,
  userStory: userStory.optional(),
  bug: bugFields
    .extend({ reproSteps: z.array(nonblank).optional() })
    .optional(),
  acceptanceCriteria: z.array(nonblank).optional(),
  tagNames: z.array(tagName).optional(),
});

function hasChanges(input: Record<string, unknown>): boolean {
  return Object.values(input).some((value) => value !== undefined);
}

export const UpdateWorkItemSchema = z
  .strictObject({
    ...editFields,
    stateId: uuid,
    userStory: userStory.refine(
      hasChanges,
      'Provide at least one User Story field.',
    ),
    bug: bugFields.refine(hasChanges, 'Provide at least one Bug field.'),
  })
  .partial()
  .refine(hasChanges, 'Provide at least one field to update.');

export const CreateChecklistItemSchema = z.strictObject({
  checklistKind: z.enum(CHECKLIST_KINDS),
  label: nonblank,
});

export const UpdateChecklistItemSchema = z
  .strictObject({
    status: z.enum(CHECKLIST_STATUSES),
    label: nonblank,
    sortOrder,
  })
  .partial()
  .refine(hasChanges, 'Provide at least one field to update.');

export const CreateReproStepSchema = z.strictObject({ stepText: nonblank });
export const UpdateReproStepSchema = CreateReproStepSchema;

const orderedIds = z
  .array(uuid)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Each ID must appear only once.',
  });
export const ReorderIdsSchema = z.strictObject({ orderedIds });

export const CreateCommentSchema = z.strictObject({ body: nonblank });
export const AttachTagSchema = z.union([
  z.strictObject({ tagId: uuid }),
  z.strictObject({ name: tagName }),
]);

export const CloseWorkItemSchema = z.strictObject({
  force: z.boolean().default(false),
});
export const RemoveWorkItemSchema = z.strictObject({
  reason: z.literal([
    ...new Set([...STORY_REMOVED_REASONS, ...BUG_REMOVED_REASONS]),
  ]),
  note: optionalText,
});
export const RestoreWorkItemSchema = z.strictObject({
  stateId: uuid.optional(),
});

export const ChangeTypeSchema = z
  .strictObject({
    targetCategoryId: uuid,
    preview: z.boolean().default(false),
    confirmationToken: nonblank.optional(),
  })
  .refine(({ preview, confirmationToken }) => preview || !!confirmationToken, {
    path: ['confirmationToken'],
    message: 'Preview the type change before confirming.',
  });

export const MoveTeamSchema = z.strictObject({
  targetTrainId: uuid,
  targetTeamId: uuid,
  targetProjectId: uuid.optional(),
  targetCategoryId: uuid.optional(),
  expectedMutationVersion: z.number().int().nonnegative(),
  expectedAffectedRiskIds: z.array(uuid).optional(),
});

export const DeleteWorkItemSchema = MoveTeamSchema.pick({
  expectedMutationVersion: true,
  expectedAffectedRiskIds: true,
}).partial();

export const DuplicateWorkItemSchema = z.strictObject({
  copyDependencies: z.boolean().default(false),
  title: nonblank,
  copyDescription: z.boolean().optional(),
  copyAc: z.boolean().optional(),
  copyChecklists: z.boolean().optional(),
  copyTags: z.boolean().optional(),
  linkRelated: z.boolean().optional(),
});

const templateScope = {
  teamId: uuid,
  layoutKind: z.enum(WORK_ITEM_LAYOUTS),
  checklistKind: z.enum(TEMPLATE_CHECKLIST_KINDS),
};

function templateIsApplicable({
  layoutKind,
  checklistKind,
}: z.infer<z.ZodObject<typeof templateScope>>) {
  return layoutKind !== 'light_story' || checklistKind !== 'dor';
}

const templateIssue = {
  path: ['checklistKind'],
  message: 'Light Stories do not have a Definition of Ready checklist.',
};

export const ChecklistTemplateCreateSchema = z
  .strictObject({
    ...templateScope,
    label: nonblank,
  })
  .refine(templateIsApplicable, templateIssue);
export const ChecklistTemplateUpdateSchema = z.strictObject({
  label: nonblank,
});
export const ChecklistTemplateReorderSchema = z
  .strictObject({
    ...templateScope,
    orderedIds,
  })
  .refine(templateIsApplicable, templateIssue);

export const TagCreateSchema = z.strictObject({ name: tagName });
export const TagRenameSchema = TagCreateSchema;
export const TagMergeSchema = z.strictObject({ targetTagId: uuid });
