import { readFileSync } from 'node:fs';
import katex from 'katex';
import { expect, it } from 'vitest';
import { kumikoIcons } from '../../src/ui/icons/kumiko-icons';
import {
  GLOSSARY_ALIASES as aliases,
  GLOSSARY_TERMS as terms,
  GLOSSARY_CATEGORIES as categories,
  GLOSSARY_DESTINATIONS as destinations,
  IMPLEMENTED_DESTINATION_ROUTES as routes,
  getTermById,
  getRenderedFormulaHtml,
  getDestination,
} from '../../src/domain/glossary';
import formulas from '../../src/domain/glossary/data/rendered-formulas.json';

it('keeps unique names and IDs and validates every reference', () => {
  expect([
    terms.length,
    aliases.length,
    categories.length,
    terms.filter((t) => t.differs).length,
  ]).toEqual([311, 23, 9, 17]);
  const entries = [...terms, ...aliases];
  expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
  expect(new Set(entries.map((e) => e.name.toLowerCase())).size).toBe(
    entries.length,
  );
  expect(new Set(categories.map((c) => c.id)).size).toBe(9);
  for (const e of entries) {
    expect(e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(e.name.trim()).toBeTruthy();
    expect(categories.map((c) => c.id)).toContain(e.category);
  }
  for (const a of aliases) expect(getTermById(a.to), a.id).toBeDefined();
  for (const t of terms) {
    expect(t.def.trim()).toBeTruthy();
    expect(['azusa', 'scrum', 'safe', 'practice']).toContain(t.origin);
    expect(['settled', 'provisional', 'future']).toContain(t.status);
    if (t.status === 'provisional') expect(t.note?.trim()).toBeTruthy();
    if (t.icon) expect(Object.hasOwn(kumikoIcons, t.icon), t.icon).toBe(true);
    for (const id of t.where) expect(getDestination(id)?.id).toBe(id);
    expect(t.related).not.toContain(t.id);
    for (const id of t.related) expect(getTermById(id), id).toBeDefined();
    for (const c of t.confuse)
      if (c.targetId) expect(getTermById(c.targetId), c.targetId).toBeDefined();
  }
  expect(JSON.stringify({ entries, categories, destinations })).not.toMatch(
    /\bEE(v\d+)?\b/,
  );
});
it('keeps registry estimates distinct from Story roll-ups and retains older names', () => {
  for (const id of [
    'projects-and-features',
    'feature-key',
    'owning-team',
    'participating-teams',
    'high-level-estimate',
    'current-high-level-estimate',
    'estimate-history',
  ]) {
    expect(getTermById(id)).toMatchObject({
      origin: 'azusa',
      category: 'work',
      status: 'settled',
      where: ['projects-and-features'],
    });
  }
  for (const id of [
    'project',
    'feature',
    'planned-sp',
    'committed-sp',
    'completed-sp',
  ])
    expect(terms.filter((t) => t.id === id)).toHaveLength(1);
  expect(aliases.find((a) => a.name === 'Actual SP')?.to).toBe('completed-sp');
  expect(getTermById('sprint-predictability')?.legacy).toContain('Say/Do');
  expect(getTermById('development-capacity')?.tex).toContain('Overhead Hours');
  expect(getTermById('estimate-history')?.def).toContain('read-only');
});
it('links only shipped screens', () => {
  expect(Object.keys(routes)).toHaveLength(19);
  expect(destinations['team-pi-board']).toMatchObject({
    implemented: true,
    route: '/',
  });
  expect(destinations['team-backlog']).toMatchObject({
    implemented: true,
    route: '/backlog',
  });
  expect(Object.keys(destinations)).toHaveLength(30);
  for (const [key, d] of Object.entries(destinations)) {
    expect(d.id).toBe(key);
    expect(d.implemented).toBe(Object.hasOwn(routes, key));
    if (!d.implemented) {
      expect(d.route).toBeNull();
      continue;
    }
    expect(d.route).toBe(routes[key as keyof typeof routes]);
    const page = readFileSync('src/app' + d.route + '/page.tsx', 'utf8');
    expect(page).not.toMatch(/\bredirect\s*\(|PlaceholderScreen/);
  }
});
it('links work-item terminology to Settings and the work item lookup', () => {
  for (const id of [
    'story',
    'bug',
    'story-point',
    'definition-of-ready',
    'definition-of-done',
    'removed',
    'severity',
    'root-cause',
  ]) {
    expect(terms.filter((term) => term.id === id)).toHaveLength(1);
  }
  expect(getTermById('story-points')).toBeUndefined();
  expect(destinations['settings-work-item-templates']).toMatchObject({
    implemented: true,
    route: '/settings/team/work-item-templates',
  });
  expect(destinations['settings-tags']).toMatchObject({
    implemented: true,
    route: '/settings/app/tags',
  });
  for (const id of ['definition-of-ready', 'definition-of-done']) {
    expect(getTermById(id)?.where).toContain('settings-work-item-templates');
  }
  expect(getTermById('tag')?.where).toContain('settings-tags');
  expect(destinations['work-item']).toMatchObject({
    implemented: true,
    route: '/work-items',
  });
  expect(destinations['work-item-bug']).toMatchObject({
    implemented: true,
    route: '/work-items',
  });
});
it('matches strict KaTeX HTML and MathML for exactly the terms with formulas', () => {
  const withTex = terms.filter((t) => t.tex);
  const hint = 'Regenerate the saved formulas with npm run glossary:formulas';
  expect(withTex).toHaveLength(13);
  expect(Object.keys(formulas).sort(), hint).toEqual(
    withTex.map((t) => t.id).sort(),
  );
  for (const t of withTex)
    expect(getRenderedFormulaHtml(t.id), t.id + ': ' + hint).toBe(
      katex.renderToString(t.tex!, {
        displayMode: true,
        throwOnError: true,
        strict: 'error',
        output: 'htmlAndMathml',
      }),
    );
  expect(getRenderedFormulaHtml('constructor')).toBeUndefined();
});
