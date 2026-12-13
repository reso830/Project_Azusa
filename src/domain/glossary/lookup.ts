import {
  GLOSSARY_ALIASES,
  GLOSSARY_ALIAS_BY_ID,
  GLOSSARY_ALIAS_BY_SLUG,
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  GLOSSARY_TERM_BY_ID,
} from './dataset';
import type {
  GlossaryCategoryGroup,
  GlossaryFacetCounts,
  GlossaryFilterState,
  GlossaryHashResolution,
  GlossaryListRow,
  GlossaryTerm,
} from './types';

export function getTermById(id: string) {
  return GLOSSARY_TERM_BY_ID.get(id);
}
export function resolveHashTarget(rawHash: string): GlossaryHashResolution {
  const rawId = rawHash.trim().replace(/^#/, '').trim();
  if (!rawId) return { kind: 'welcome' };
  const id = rawId.toLowerCase();
  const term = getTermById(id);
  if (term) return { kind: 'term', term, normalizedHash: '#' + term.id };
  const alias = GLOSSARY_ALIAS_BY_ID.get(id) ?? GLOSSARY_ALIAS_BY_SLUG.get(id);
  if (alias) {
    const target = getTermById(alias.to)!;
    return {
      kind: 'alias',
      alias,
      term: target,
      normalizedHash: '#' + target.id,
    };
  }
  return { kind: 'not-found', rawId };
}

export function joinListOr(items: readonly string[]) {
  return items.length < 2
    ? items.join('')
    : items.slice(0, -1).join(', ') + ' or ' + items.at(-1);
}

function match(term: GlossaryTerm, q: string): GlossaryListRow | undefined {
  const includes = (text: string) => text.toLowerCase().includes(q);
  const direct = [term.name, term.abbr ?? '', ...term.also].some(includes);
  const legacy = direct ? undefined : term.legacy.find(includes);
  if (!direct && !legacy && !includes(term.def)) return;
  return {
    kind: 'term',
    term,
    id: term.id,
    matchedLegacy: !!legacy,
    preview: legacy ? 'Older name: ' + legacy : term.def,
  };
}

function name(row: GlossaryListRow) {
  return row.kind === 'term' ? row.term.name : row.alias.name;
}
export function filterGlossary(
  state: GlossaryFilterState,
): GlossaryCategoryGroup[] {
  const q = state.query.trim().toLowerCase();
  const keep = (term: GlossaryTerm) =>
    (state.origin === 'all' || state.origin === term.origin) &&
    (state.status === 'all' || state.status === term.status);
  const groups = new Map(
    GLOSSARY_CATEGORIES.filter(
      (c) => state.category === 'all' || c.id === state.category,
    ).map((category) => [
      category.id,
      { category, rows: [] as GlossaryListRow[] },
    ]),
  );
  for (const term of GLOSSARY_TERMS) {
    if (!keep(term)) continue;
    const row = match(term, q);
    if (row) groups.get(term.category)?.rows.push(row);
  }
  for (const alias of GLOSSARY_ALIASES) {
    const targetTerm = getTermById(alias.to)!;
    if (keep(targetTerm) && alias.name.toLowerCase().includes(q))
      groups.get(alias.category)?.rows.push({
        kind: 'alias',
        alias,
        id: alias.id,
        targetTerm,
        preview: 'See ' + targetTerm.name,
      });
  }
  for (const group of groups.values())
    group.rows.sort((a, b) => name(a).localeCompare(name(b), 'en'));
  return [...groups.values()].filter((g) => g.rows.length);
}

export function isTermInFilteredGroups(
  termId: string,
  groups: GlossaryCategoryGroup[],
) {
  return groups.some((g) =>
    g.rows.some((row) => row.kind === 'term' && row.id === termId),
  );
}

// Count canonical terms once, ignoring only the facet being counted.
export function computeFacetCounts(
  state: GlossaryFilterState,
): GlossaryFacetCounts {
  const categories = {
    all: 0,
    org: 0,
    capacity: 0,
    work: 0,
    pi: 0,
    sprint: 0,
    flow: 0,
    metrics: 0,
    calendar: 0,
    settings: 0,
  };
  const origins = { all: 0, azusa: 0, scrum: 0, safe: 0, practice: 0 };
  const statuses = { all: 0, settled: 0, provisional: 0, future: 0 };
  const q = state.query.trim().toLowerCase();
  for (const t of GLOSSARY_TERMS) {
    if (!match(t, q)) continue;
    const category = state.category === 'all' || state.category === t.category;
    const origin = state.origin === 'all' || state.origin === t.origin;
    const status = state.status === 'all' || state.status === t.status;
    if (origin && status) {
      categories.all++;
      categories[t.category]++;
    }
    if (category && status) {
      origins.all++;
      origins[t.origin]++;
    }
    if (category && origin) {
      statuses.all++;
      statuses[t.status]++;
    }
  }
  return { categories, origins, statuses };
}
