import { expect, it } from 'vitest';
import {
  computeFacetCounts,
  filterGlossary,
  resolveHashTarget,
  isTermInFilteredGroups,
  joinListOr,
  type GlossaryFilterState,
} from '../../src/domain/glossary';
const all: GlossaryFilterState = {
  query: '',
  category: 'all',
  origin: 'all',
  status: 'all',
};
it('resolves canonical IDs before alias slugs and preserves invalid IDs', () => {
  for (const hash of ['', '#', ' # '])
    expect(resolveHashTarget(hash)).toEqual({ kind: 'welcome' });
  for (const [hash, id] of [
    ['#NoRmalized-Velocity', 'normalized-velocity'],
    ['program-increment', 'program-increment'],
  ])
    expect(resolveHashTarget(hash!)).toMatchObject({
      kind: 'term',
      normalizedHash: '#' + id,
    });
  for (const hash of ['#iteration', 'alias-iteration', '#ITERATION'])
    expect(resolveHashTarget(hash)).toMatchObject({
      kind: 'alias',
      term: { id: 'sprint' },
      normalizedHash: '#sprint',
    });
  expect(resolveHashTarget('#actual-sp')).toMatchObject({
    kind: 'alias',
    normalizedHash: '#completed-sp',
  });
  expect(resolveHashTarget('#MissING')).toEqual({
    kind: 'not-found',
    rawId: 'MissING',
  });
});
it('matches partial names, abbreviations, definitions, aliases and older names', () => {
  const rows = (query: string) =>
    filterGlossary({ ...all, query }).flatMap((g) => g.rows);
  for (const q of ['pLanning int', 'PI', 'configurable planning period'])
    expect(rows(q).some((r) => r.id === 'program-increment')).toBe(true);
  expect(rows('iteraTion')).toContainEqual(
    expect.objectContaining({ kind: 'alias', preview: 'See Sprint' }),
  );
  for (const [query, id] of [
    ['Overhead Reserve', 'overhead-deduction'],
    ['Say/Do', 'sprint-predictability'],
  ] as const)
    expect(rows(query.toLowerCase())).toContainEqual(
      expect.objectContaining({
        id,
        matchedLegacy: true,
        preview: 'Older name: ' + query,
      }),
    );
  expect(rows('EEv1')).toEqual([]);
});
it('groups and sorts alias and canonical rows together', () => {
  const groups = filterGlossary(all);
  expect(groups).toHaveLength(9);
  expect(groups.flatMap((g) => g.rows)).toHaveLength(334);
  for (const g of groups) {
    const names = g.rows.map((r) =>
      r.kind === 'alias' ? r.alias.name : r.term.name,
    );
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  }
});
it('composes filters and counts canonical matches without each facet’s own constraint', () => {
  expect(computeFacetCounts(all).categories.all).toBe(311);
  const state: GlossaryFilterState = {
    query: 'Say/Do',
    category: 'metrics',
    origin: 'azusa',
    status: 'settled',
  };
  expect(
    isTermInFilteredGroups('sprint-predictability', filterGlossary(state)),
  ).toBe(true);
  expect(isTermInFilteredGroups('planned-sp', filterGlossary(state))).toBe(
    false,
  );
  expect(filterGlossary({ ...state, category: 'work' })).toEqual([]);
  expect(
    computeFacetCounts({ ...state, category: 'work' }).categories.metrics,
  ).toBe(1);
  expect(computeFacetCounts({ ...state, origin: 'safe' }).origins.azusa).toBe(
    1,
  );
  expect(
    computeFacetCounts({ ...state, status: 'future' }).statuses.settled,
  ).toBe(1);
  expect(
    computeFacetCounts({ ...state, status: 'future' }).categories.all,
  ).toBe(0);
});
it('joins alternative names', () => {
  expect(joinListOr([])).toBe('');
  expect(joinListOr(['a'])).toBe('a');
  expect(joinListOr(['a', 'b', 'c'])).toBe('a, b or c');
});
