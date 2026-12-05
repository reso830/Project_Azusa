import { z } from 'zod';

const categoryId = z.uuidv4();
const overheadDefault = z.strictObject({
  categoryId,
  fixedHoursValue: z.number().min(0).max(744).multipleOf(0.25).nullable(),
  percentValue: z.number().min(0).max(100).nullable(),
});
const allocationOverride = z.strictObject({
  categoryId,
  overridePct: z.number().int().min(0).max(100).nullable(),
});

export const UpdateTeamDefaultsSchema = z.strictObject({
  teamId: z.uuidv4(),
  planningStyle: z.enum(['owner', 'distributed']).optional(),
  hoursPerDay: z.number().min(1).max(24).multipleOf(0.5).optional(),
  dailyStandupMinutes: z
    .number()
    .int()
    .min(0)
    .max(120)
    .multipleOf(15)
    .optional(),
  velocityRollingWindow: z.number().int().min(1).max(12).optional(),
  seedNormalizedVelocity: z.number().min(0).max(1000).nullable().optional(),
  deductionMode: z.enum(['fixed_hours', 'percent']).optional(),
  overheadDefaults: z.array(overheadDefault).optional(),
  allocationOverrides: z.array(allocationOverride).optional(),
});

type Category = {
  id: string;
  name: string;
  shortLabel: string;
  color: string;
  kind: 'development' | 'overhead';
  recordStatus: 'active' | 'archived';
  defaultPct: number | null;
};

export function resolveTeamAllocationDefaultsView(
  categories: readonly Category[],
  overrides: ReadonlyMap<string, number | null>,
) {
  const rows = categories
    .filter(
      ({ kind, recordStatus }) =>
        kind === 'development' && recordStatus === 'active',
    )
    .map(({ id, name, shortLabel, color, defaultPct }) => {
      const artDefaultPct = defaultPct ?? 0;
      const teamOverridePct = overrides.get(id) ?? null;
      return {
        categoryId: id,
        categoryName: name,
        shortLabel,
        color,
        artDefaultPct,
        teamOverridePct,
        effectivePct: teamOverridePct ?? artDefaultPct,
        source:
          teamOverridePct === null
            ? ('art_default' as const)
            : ('team_override' as const),
      };
    });
  const effectiveTotalPct = rows.reduce(
    (total, row) => total + row.effectivePct,
    0,
  );
  const isValid = effectiveTotalPct === 100;
  return {
    rows,
    effectiveTotalPct,
    isValid,
    hasDrift: rows.length > 0 && !isValid,
  };
}
