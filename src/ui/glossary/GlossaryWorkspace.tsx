'use client';
import {
  startTransition,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  GLOSSARY_CATEGORIES,
  computeFacetCounts,
  filterGlossary,
  isTermInFilteredGroups,
  resolveHashTarget,
  type GlossaryFilterState,
  type GlossaryHashResolution,
} from '@/domain/glossary';
import { KumikoIcon } from '../icons/KumikoIcon';
import { GlossaryDetailPane, TermBadges } from './GlossaryDetailPane';
import styles from './glossary.module.css';

const defaults: GlossaryFilterState = {
  query: '',
  category: 'all',
  origin: 'all',
  status: 'all',
};
const topics = [
  { id: 'all' as const, label: 'All terms' },
  ...GLOSSARY_CATEGORIES,
];
const sources = [
  { id: 'all', label: 'All sources' },
  { id: 'azusa', label: 'Azusa' },
  { id: 'scrum', label: 'Scrum Guide' },
  { id: 'safe', label: 'SAFe' },
  { id: 'practice', label: 'Agile practice' },
] as const;
const statuses = [
  { id: 'all', label: 'Any status' },
  { id: 'settled', label: 'Settled' },
  { id: 'provisional', label: 'Provisional' },
  { id: 'future', label: 'Future' },
] as const;

export function GlossaryWorkspace() {
  const [filters, setFilters] = useState(defaults);
  // The server cannot see URL fragments. Wait for the client before showing Welcome.
  const [target, setTarget] = useState<GlossaryHashResolution | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLElement>(null);
  const detail = useRef<HTMLElement>(null);
  const groups = useMemo(() => filterGlossary(filters), [filters]);
  const counts = useMemo(() => computeFacetCounts(filters), [filters]);
  const selected = target && 'term' in target ? target.term.id : undefined;

  useLayoutEffect(() => {
    function sync() {
      const hash = window.location.hash;
      const next = resolveHashTarget(
        /^#(?:%20|%09|%0a|%0d)+$/i.test(hash) ? '' : hash,
      );
      if (
        'normalizedHash' in next &&
        next.normalizedHash !== window.location.hash
      )
        window.history.replaceState(null, '', next.normalizedHash);
      setTarget(next);
    }
    sync();
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);
  useLayoutEffect(() => {
    if (
      target &&
      target.kind !== 'welcome' &&
      window.matchMedia('(max-width: 1180px)').matches
    )
      detail.current?.scrollIntoView({ block: 'start' });
  }, [target]);
  useLayoutEffect(() => {
    const panel = list.current;
    if (!panel) return;
    const row = panel.querySelector('[aria-current="true"]');
    if (!row) {
      panel.scrollTop = 0;
      return;
    }
    const bounds = panel.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    if (item.top < bounds.top) panel.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom)
      panel.scrollTop += item.bottom - bounds.bottom;
  }, [filters, selected]);
  function navigate(id?: string) {
    const hash = id ? '#' + id : '';
    if (window.location.hash !== hash)
      window.history.pushState(null, '', hash || '/glossary');
    // Commit the pane alongside the App Router's history update.
    startTransition(() => setTarget(resolveHashTarget(hash)));
    detail.current?.focus({ preventScroll: true });
    detail.current?.scrollIntoView({ block: 'start' });
  }
  function facet<K extends 'category' | 'origin' | 'status'>(
    field: K,
    options: readonly { id: GlossaryFilterState[K]; label: string }[],
    totals: Record<GlossaryFilterState[K], number>,
  ) {
    return options.map(({ id, label }) => (
      <button
        key={field + id}
        aria-pressed={filters[field] === id}
        onClick={() => setFilters({ ...filters, [field]: id })}
      >
        <span>{label}</span>
        <span>{totals[id]}</span>
      </button>
    ));
  }
  return (
    <div className={styles.workspace}>
      <nav aria-label="Glossary categories" className={styles.discovery}>
        <h1>Glossary</h1>
        <label>
          <KumikoIcon name="search" size={16} color="var(--color-muted)" />
          <input
            ref={search}
            type="search"
            aria-label="Search terms and abbreviations"
            placeholder="Search, e.g. SP or Load"
            value={filters.query}
            onChange={(e) => setFilters({ ...filters, query: e.target.value })}
          />
        </label>
        {facet('category', topics, counts.categories)}
        <hr />
        <h2>Source</h2>
        {facet('origin', sources, counts.origins)}
        <hr />
        <h2>Status</h2>
        {facet('status', statuses, counts.statuses)}
      </nav>
      <div className={styles.panels}>
        <section aria-label="Terms" ref={list} className={styles.list}>
          {groups.map(({ category, rows }) => (
            <div key={category.id}>
              <h2>{category.label}</h2>
              {rows.map((row) =>
                row.kind === 'alias' ? (
                  <button
                    key={row.id}
                    className={styles.alias}
                    onClick={() => navigate(row.targetTerm.id)}
                  >
                    <span>{row.alias.name}</span>
                    <span>{row.preview}</span>
                  </button>
                ) : (
                  <button
                    key={row.id}
                    aria-current={selected === row.id ? 'true' : undefined}
                    onClick={() => navigate(row.id)}
                  >
                    <span>
                      {row.term.name}
                      <TermBadges term={row.term} />
                    </span>
                    <span>{row.preview}</span>
                  </button>
                ),
              )}
            </div>
          ))}
          {!groups.length && (
            <div className={styles.empty}>
              <p role="status">
                {filters.query
                  ? 'No terms match “' + filters.query + '”.'
                  : 'No terms match these filters.'}
              </p>
              <button
                className={styles.action}
                onClick={() => {
                  setFilters(defaults);
                  search.current?.focus();
                }}
              >
                Reset filters
              </button>
            </div>
          )}
        </section>
        <article
          ref={detail}
          tabIndex={-1}
          aria-labelledby={target ? 'term-title' : undefined}
          className={styles.detail}
        >
          {target && (
            <GlossaryDetailPane
              key={selected ?? target.kind}
              target={target}
              outside={!!selected && !isTermInFilteredGroups(selected, groups)}
              navigate={navigate}
            />
          )}
        </article>
      </div>
    </div>
  );
}
