import { z } from 'zod';
import { FEATURE_PASTEL_TOKENS } from './feature-palette';

const uuid = z.uuidv4();
const projectFields = {
  name: z.string().trim().min(1).max(120),
  description: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((description) => (description === '' ? null : description)),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i, 'Enter a color such as #2F62C8')
    .transform((color) => color.toUpperCase()),
};

const featureFields = {
  projectId: uuid,
  owningTeamId: uuid,
  piId: uuid,
  name: z.string().trim().min(1).max(160),
  description: z.string().max(4000).nullish(),
  targetDate: z.iso.date('Enter a valid date in YYYY-MM-DD format').nullish(),
  colorToken: z.enum(FEATURE_PASTEL_TOKENS),
};

const featureKey = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .refine((key) => !/[\p{Cc}\u2028\u2029]/u.test(key), {
    message: 'Feature keys cannot contain line breaks or control characters',
  });

function hasChanges(patch: Record<string, unknown>): boolean {
  return Object.values(patch).some((value) => value !== undefined);
}

export const RegistryQuerySchema = z.strictObject({ trainId: uuid.optional() });

export const CreateProjectSchema = z.strictObject({
  trainId: uuid,
  ...projectFields,
});

export const UpdateProjectSchema = z
  .strictObject(projectFields)
  .partial()
  .refine(hasChanges, 'Provide at least one field to update');

export const HighLevelEstimateInputSchema = z.strictObject({
  value: z
    .number()
    .positive()
    .max(99999999.99)
    .refine((value) => /^\d+(\.\d{1,2})?$/.test(String(value)), {
      message: 'Enter an estimate with at most two decimal places',
    }),
  unit: z.enum(['days', 'weeks', 'sp']),
  note: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((note) => (note === '' ? null : note)),
});

export type HighLevelEstimateUnit = z.infer<
  typeof HighLevelEstimateInputSchema
>['unit'];
export const CreateEstimateRevisionSchema = HighLevelEstimateInputSchema;
export const UpdateEstimateRevisionSchema =
  HighLevelEstimateInputSchema.partial().refine(
    hasChanges,
    'Provide at least one field to update',
  );
export const MoveProjectFeaturesSchema = z.strictObject({
  targetProjectId: uuid,
});

export const CreateFeatureSchema = z.strictObject({
  ...featureFields,
  featureKey: z
    .string()
    .nullish()
    .transform((key) => key?.trim() || undefined)
    .pipe(featureKey.optional()),
  initialEstimate: HighLevelEstimateInputSchema.nullish(),
});

export const CreateFeatureCommentSchema = z.strictObject({
  body: z.string().trim().min(1).max(4000),
});

export const FeatureImpactQuerySchema = z
  .strictObject({
    targetProjectId: uuid.optional(),
    targetPiId: uuid.optional(),
    targetTeamId: uuid.optional(),
    action: z.enum(['move', 'delete']).optional(),
    projectId: uuid.optional(),
    piId: uuid.optional(),
  })
  .transform(({ projectId, piId, ...query }) => ({
    ...query,
    targetProjectId: query.targetProjectId ?? projectId,
    targetPiId: query.targetPiId ?? piId,
  }))
  .refine(
    ({ action, ...targets }) => action === 'delete' || hasChanges(targets),
    'Provide a target Project, PI or Team',
  );

const expectedImpactPreviewRevision = z.string().regex(/^[a-f0-9]{64}$/i);
export const DeleteFeatureSchema = z.strictObject({
  expectedImpactPreviewRevision: expectedImpactPreviewRevision.optional(),
});

export const UpdateFeatureSchema = z
  .strictObject({
    ...featureFields,
    featureKey,
    expectedImpactPreviewRevision,
  })
  .partial()
  .refine(
    (patch) =>
      Object.entries(patch).some(
        ([key, value]) =>
          key !== 'expectedImpactPreviewRevision' && value !== undefined,
      ),
    'Provide at least one field to update',
  );

export function normalizeKeyForCompare(key: string): string {
  return key.trim().toLowerCase();
}

export function formatAutoFeatureKey(number: number): string {
  return `F-${number}`;
}
