import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_COLOR_TOKEN,
  FEATURE_PASTEL_BY_TOKEN,
  FEATURE_PASTEL_PALETTE,
  FEATURE_PASTEL_TOKENS,
  PROJECT_COLOR_PRESETS,
  getFeaturePastel,
  projectColorLabel,
} from '@/domain/registry/feature-palette';
import {
  deriveCurrentHighLevelEstimate,
  deriveParticipatingTeams,
  formatHighLevelEstimate,
  type EstimateRevisionView,
} from '@/domain/registry/read-models';
import {
  CreateEstimateRevisionSchema,
  CreateFeatureSchema,
  CreateProjectSchema,
  HighLevelEstimateInputSchema,
  MoveProjectFeaturesSchema,
  RegistryQuerySchema,
  UpdateEstimateRevisionSchema,
  UpdateFeatureSchema,
  UpdateProjectSchema,
  formatAutoFeatureKey,
  normalizeKeyForCompare,
} from '@/domain/registry/schemas';

const projectInput = {
  trainId: '10000000-0000-4000-8000-000000000001',
  name: 'Saved Payments',
  color: '#2F62C8',
};

const featureInput = {
  projectId: '10000000-0000-4000-8000-000000000002',
  owningTeamId: '10000000-0000-4000-8000-000000000003',
  piId: '10000000-0000-4000-8000-000000000004',
  name: 'Saved cards',
  colorToken: 'sky',
};

describe('registry palettes', () => {
  it('keeps the canonical token order and exact background, border, and swatch values', () => {
    const expected = [
      ['sky', '#E4EEFC', '#A8C3EE', '#4A7FD4'],
      ['aqua', '#DDF3F1', '#96D3CC', '#2A9D8F'],
      ['lilac', '#EEE7FB', '#C3B0EC', '#8B6BD1'],
      ['sand', '#F6EEDB', '#DCC79A', '#B8932E'],
      ['rose', '#FBE6EC', '#EDB0C0', '#CC5A7A'],
      ['moss', '#E8F1D9', '#B9D394', '#6E9A2E'],
      ['slate', '#E5E9F0', '#B4BFCF', '#5F6F86'],
      ['clay', '#F3E3DC', '#D9B3A3', '#A86A52'],
      ['coral', '#FCE4DF', '#EEAD9F', '#C96D5B'],
      ['butter', '#FBF4D2', '#E6D786', '#A48B23'],
      ['mint', '#DDF5E4', '#9FD8B0', '#3B9B68'],
      ['ice', '#E1F3FA', '#A0D2E7', '#387FA4'],
      ['periwinkle', '#E6E9FC', '#ABB7F0', '#6076C7'],
      ['orchid', '#F4E5F7', '#DAB4E4', '#9B63B0'],
      ['tangerine', '#FCE8D6', '#EFB88A', '#C6732D'],
      ['olive', '#F0F0D8', '#CED09C', '#878A41'],
    ];

    expect(FEATURE_PASTEL_TOKENS).toEqual(expected.map(([token]) => token));
    expect(
      FEATURE_PASTEL_PALETTE.map(({ token, bg, border, swatch }) => [
        token,
        bg,
        border,
        swatch,
      ]),
    ).toEqual(expected);
    expect(Object.values(FEATURE_PASTEL_BY_TOKEN)).toEqual(
      FEATURE_PASTEL_PALETTE,
    );
    expect(DEFAULT_FEATURE_COLOR_TOKEN).toBe('sky');
    expect(getFeaturePastel('sky')).toEqual({
      token: 'sky',
      bg: '#E4EEFC',
      border: '#A8C3EE',
      swatch: '#4A7FD4',
    });
  });

  it('derives the sixteen Project swatches from the Feature palette', () => {
    expect(PROJECT_COLOR_PRESETS).toEqual(
      FEATURE_PASTEL_PALETTE.map(({ swatch }) => swatch),
    );
    expect(projectColorLabel('#4a7fd4')).toBe('Sky');
    expect(projectColorLabel('#123456')).toBe('Custom');
    expect(
      CreateProjectSchema.parse({ ...projectInput, color: '#123456' }).color,
    ).toBe('#123456');
  });
});

describe('registry request schemas', () => {
  it('validates estimate revisions and move targets as strict partial updates and UUID references', () => {
    expect(UpdateEstimateRevisionSchema.parse({ note: '' })).toEqual({
      note: null,
    });
    for (const input of [
      {},
      { value: 1.234 },
      { unit: 'hours' },
      { note: null, revisionNumber: 2 },
    ])
      expect(UpdateEstimateRevisionSchema.safeParse(input).success).toBe(false);
    const input = { targetProjectId: featureInput.projectId };
    expect(MoveProjectFeaturesSchema.parse(input)).toEqual(input);
    expect(
      MoveProjectFeaturesSchema.safeParse({ ...input, count: 2 }).success,
    ).toBe(false);
    expect(
      MoveProjectFeaturesSchema.safeParse({ targetProjectId: 'invalid' })
        .success,
    ).toBe(false);
  });
  it('accepts an optional ART query and rejects invalid IDs or extra fields', () => {
    expect(RegistryQuerySchema.parse({})).toEqual({});
    expect(
      RegistryQuerySchema.parse({ trainId: projectInput.trainId }),
    ).toEqual({
      trainId: projectInput.trainId,
    });
    expect(RegistryQuerySchema.safeParse({ trainId: 'bad-id' }).success).toBe(
      false,
    );
    expect(
      RegistryQuerySchema.safeParse({ includeArchived: true }).success,
    ).toBe(false);
  });

  it('normalizes Project form values and lets a patch clear its description', () => {
    expect(
      CreateProjectSchema.parse({
        ...projectInput,
        name: ' Saved Payments ',
        description: ' Scope ',
        color: '#2f62c8',
      }),
    ).toEqual({ ...projectInput, description: 'Scope' });
    expect(UpdateProjectSchema.parse({ description: '  ' })).toEqual({
      description: null,
    });
    expect(UpdateProjectSchema.parse({ color: '#00b0f0' })).toEqual({
      color: '#00B0F0',
    });
  });

  it('rejects invalid Projects and immutable or empty patches', () => {
    for (const fields of [
      { name: ' ' },
      { name: 'n'.repeat(121) },
      { color: '#123' },
      { color: '#GG0000' },
      { description: 'a'.repeat(2001) },
      { trainId: 'invalid' },
      { createdBy: 'operator' },
    ]) {
      expect(
        CreateProjectSchema.safeParse({ ...projectInput, ...fields }).success,
      ).toBe(false);
    }
    for (const patch of [{}, { trainId: projectInput.trainId }, { name: '' }]) {
      expect(UpdateProjectSchema.safeParse(patch).success).toBe(false);
    }
  });

  it('normalizes creation keys for auto-generation and trims manual keys on both paths', () => {
    expect(CreateFeatureSchema.parse(featureInput).featureKey).toBeUndefined();
    for (const featureKey of ['', '  ', null]) {
      expect(
        CreateFeatureSchema.parse({ ...featureInput, featureKey }).featureKey,
      ).toBeUndefined();
    }
    expect(
      CreateFeatureSchema.parse({ ...featureInput, featureKey: ' PAY-100 ' })
        .featureKey,
    ).toBe('PAY-100');
    expect(UpdateFeatureSchema.parse({ featureKey: ' F-1a ' })).toEqual({
      featureKey: 'F-1a',
    });
    expect(normalizeKeyForCompare(' F-1A ')).toBe('f-1a');
    expect(formatAutoFeatureKey(12)).toBe('F-12');
  });

  it('rejects invalid Feature metadata on create and update', () => {
    for (const fields of [
      { featureKey: 'A'.repeat(33) },
      { featureKey: 'F-1\tB' },
      { featureKey: 'F-1\nB' },
      { featureKey: 'F-1\u0000B' },
      { name: ' ' },
      { name: 'n'.repeat(161) },
      { description: 'a'.repeat(4001) },
      { projectId: 'invalid' },
      { owningTeamId: 'invalid' },
      { piId: 'invalid' },
      { targetDate: '2027-02-30' },
      { targetDate: '2027-13-01' },
      { targetDate: '2027-2-01' },
      { targetDate: '2027-02-28\n' },
      { priority: 1 },
      { colorToken: 'unknown' },
    ]) {
      expect(
        CreateFeatureSchema.safeParse({ ...featureInput, ...fields }).success,
      ).toBe(false);
      expect(UpdateFeatureSchema.safeParse(fields).success).toBe(false);
    }
  });

  it('accepts real dates and nullable fields while rejecting empty patches and blank edited keys', () => {
    expect(
      CreateFeatureSchema.parse({
        ...featureInput,
        targetDate: '2028-02-29',
        initialEstimate: null,
      }),
    ).toMatchObject({
      targetDate: '2028-02-29',
      initialEstimate: null,
    });
    expect(
      UpdateFeatureSchema.parse({ description: null, targetDate: null }),
    ).toEqual({
      description: null,
      targetDate: null,
    });
    for (const patch of [
      {},
      { featureKey: ' ' },
      { featureKey: null },
      { initialEstimate: null },
    ]) {
      expect(UpdateFeatureSchema.safeParse(patch).success).toBe(false);
    }
  });
});

describe('High-Level Estimates', () => {
  it('accepts positive cent values through both request paths', () => {
    for (const value of [0.25, 0.29, 1.1, 1.13, 4.35, 4.5, 15, 99999999.99]) {
      for (const unit of ['days', 'weeks', 'sp']) {
        const input = { value, unit, note: ' Refinement ' };
        const expected = { value, unit, note: 'Refinement' };
        expect(HighLevelEstimateInputSchema.parse(input)).toEqual(expected);
        expect(
          CreateFeatureSchema.parse({ ...featureInput, initialEstimate: input })
            .initialEstimate,
        ).toEqual(expected);
        expect(CreateEstimateRevisionSchema.parse(input)).toEqual(expected);
      }
    }
    expect(
      CreateEstimateRevisionSchema.parse({
        value: 15,
        unit: 'days',
        note: '  ',
      }).note,
    ).toBeNull();
  });

  it('rejects invalid amounts, units, or notes through both request paths', () => {
    const invalid = [
      ...[0, -1, 1.234, 1.000000000001, 100000000, NaN, Infinity, '15'].map(
        (value) => ({ value, unit: 'days' }),
      ),
      { value: 15, unit: 'hours' },
      { value: 15, unit: 'days', note: 'a'.repeat(501) },
      { value: 15, unit: 'days', createdBy: 'operator' },
    ];
    for (const input of invalid) {
      expect(HighLevelEstimateInputSchema.safeParse(input).success).toBe(false);
      expect(
        CreateFeatureSchema.safeParse({
          ...featureInput,
          initialEstimate: input,
        }).success,
      ).toBe(false);
      expect(CreateEstimateRevisionSchema.safeParse(input).success).toBe(false);
    }
  });

  it('formats the stored value and unit without converting the estimate', () => {
    expect(formatHighLevelEstimate(15, 'days')).toBe('15 days');
    expect(formatHighLevelEstimate(4.5, 'weeks')).toBe('4.5 weeks');
    expect(formatHighLevelEstimate(20, 'sp')).toBe('20 SP');
    expect(formatHighLevelEstimate(1, 'days')).toBe('1 day');
    expect(formatHighLevelEstimate(1, 'weeks')).toBe('1 week');
    expect(formatHighLevelEstimate(1, 'sp')).toBe('1 SP');
  });

  it('derives the current estimate by revision number even if history is unordered', () => {
    const first: EstimateRevisionView = {
      id: 'first',
      revisionNumber: 1,
      estimateValue: 15,
      estimateUnit: 'days',
      note: null,
      createdAt: '2026-12-11T09:00:00.000Z',
      createdBy: 'local:sm',
      editedAt: null,
      editedBy: null,
    };
    const second: EstimateRevisionView = {
      ...first,
      id: 'second',
      revisionNumber: 2,
      estimateValue: 4.5,
      estimateUnit: 'weeks',
    };
    expect(deriveCurrentHighLevelEstimate([second, first])).toEqual(second);
    expect(deriveCurrentHighLevelEstimate([])).toBeNull();
  });
});

describe('participating Teams', () => {
  it('deduplicates by Team ID and orders by name then ID while retaining archived Teams', () => {
    const siargao = {
      owningTeamId: '3',
      owningTeamName: 'Siargao',
      owningTeamStatus: 'archived',
    } as const;
    const palawan = {
      owningTeamId: '2',
      owningTeamName: 'Palawan',
      owningTeamStatus: 'active',
    } as const;
    const bohol = {
      owningTeamId: '4',
      owningTeamName: 'Bohol',
      owningTeamStatus: 'active',
    } as const;
    expect(
      deriveParticipatingTeams([
        siargao,
        palawan,
        siargao,
        bohol,
        { ...palawan, owningTeamId: '1' },
      ]),
    ).toEqual([
      { id: '4', name: 'Bohol', recordStatus: 'active' },
      { id: '1', name: 'Palawan', recordStatus: 'active' },
      { id: '2', name: 'Palawan', recordStatus: 'active' },
      { id: '3', name: 'Siargao', recordStatus: 'archived' },
    ]);
    expect(deriveParticipatingTeams([])).toEqual([]);
  });
});
