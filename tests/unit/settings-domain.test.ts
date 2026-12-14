import { expect, it } from 'vitest';
import { SETTINGS_NAV_GROUPS } from '@/domain/settings/nav';
import {
  resolveTeamAllocationDefaultsView,
  UpdateTeamDefaultsSchema,
} from '@/domain/settings/schemas';
import { SAMPLE_CATEGORY_CATALOG } from '@/domain/categories/sample-catalog';

const teamId = '11111111-1111-4111-8111-111111111111';

it('defines eight active Settings sections and keeps three upcoming sections disabled', () => {
  expect(SETTINGS_NAV_GROUPS.map(({ label }) => label)).toEqual([
    'Organization',
    'ART settings',
    'Team settings',
    'App settings',
  ]);
  const items = SETTINGS_NAV_GROUPS.flatMap(({ items }) => [...items]);
  const active = items.filter(({ disabled }) => !disabled);
  expect(active).toHaveLength(8);
  expect(active).toEqual(
    expect.arrayContaining([
      {
        label: 'Work item templates',
        href: '/settings/team/work-item-templates',
        disabled: false,
      },
      { label: 'Tags', href: '/settings/app/tags', disabled: false },
    ]),
  );
  const upcoming = items.filter(({ disabled }) => disabled);
  expect(upcoming.map(({ label }) => label)).toEqual([
    'Workflows',
    'Flags and thresholds',
    'Iteration board',
  ]);
  expect(upcoming.every(({ availabilityNote }) => availabilityNote)).toBe(true);
});

it('validates partial Settings patches with independent overhead values', () => {
  for (const dailyStandupMinutes of [0, 15, 30, 120]) {
    expect(
      UpdateTeamDefaultsSchema.safeParse({
        teamId,
        dailyStandupMinutes,
        velocityRollingWindow: 12,
        deductionMode: 'fixed_hours',
        overheadDefaults: [
          { categoryId: teamId, fixedHoursValue: 2.25, percentValue: 50 },
        ],
      }).success,
    ).toBe(true);
  }
  for (const patch of [
    { dailyStandupMinutes: 5 },
    { velocityRollingWindow: 13 },
    { deductionMode: 'fixed_days' },
    { actorId: teamId },
    {
      overheadDefaults: [
        { categoryId: teamId, fixedHoursValue: 2.1, percentValue: 50 },
      ],
    },
  ]) {
    expect(
      UpdateTeamDefaultsSchema.safeParse({ teamId, ...patch }).success,
    ).toBe(false);
  }
});

it('resolves sparse Team overrides and reports drift without redistribution', () => {
  const categories = [
    {
      id: 'a',
      name: 'Feature',
      shortLabel: 'F',
      color: '#112233',
      defaultPct: 60,
      kind: 'development',
      recordStatus: 'active',
    },
    {
      id: 'b',
      name: 'Support',
      shortLabel: 'S',
      color: '#223344',
      defaultPct: 40,
      kind: 'development',
      recordStatus: 'active',
    },
    {
      id: 'c',
      name: 'Archived',
      shortLabel: 'A',
      color: '#334455',
      defaultPct: 30,
      kind: 'development',
      recordStatus: 'archived',
    },
  ] as const;
  expect(
    resolveTeamAllocationDefaultsView(categories, new Map()),
  ).toMatchObject({
    effectiveTotalPct: 100,
    isValid: true,
    hasDrift: false,
  });
  expect(
    resolveTeamAllocationDefaultsView(categories, new Map([['a', 0]])),
  ).toMatchObject({
    effectiveTotalPct: 40,
    isValid: false,
    hasDrift: true,
    rows: [
      { effectivePct: 0, source: 'team_override' },
      { effectivePct: 40, source: 'art_default' },
    ],
  });
  expect(
    SAMPLE_CATEGORY_CATALOG.find(({ name }) => name === 'Training')?.color,
  ).toBe('#00B0F0');
});
