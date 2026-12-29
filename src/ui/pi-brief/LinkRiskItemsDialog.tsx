'use client';

import { useEffect, useState } from 'react';
import type { PiBriefRiskItem } from '@/domain/pi-brief';
import d from '../dependencies/dependencies.module.css';
import { SearchInput } from '../dependencies/DependencyFields';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api, MutationDialog } from '../organization/controls';
import w from '../work-items/work-items.module.css';
import { Segmented } from './BriefFields';
import s from './pi-brief.module.css';

export type RiskLink = Pick<
  PiBriefRiskItem['links'][number],
  'targetType' | 'targetId' | 'keyLabel' | 'titleLabel' | 'isRemovedTarget'
>;
export const linkKey = (link: RiskLink) => link.targetType + link.targetId;

const kinds: Record<RiskLink['targetType'], { filter: string; label: string }> =
  {
    feature: { filter: 'Features', label: 'Feature' },
    work_item: { filter: 'Stories', label: 'Story' },
    internal_dependency: { filter: 'Dependencies', label: 'Dependency' },
    external_dependency: { filter: 'Dependencies', label: 'Dependency' },
    iteration: { filter: 'Sprints', label: 'Sprint' },
  };

export function LinkRiskItemsDialog({
  target,
  scope,
  links,
  close,
  done,
}: {
  target: string;
  scope: { teamId: string; piId: string };
  links: readonly RiskLink[];
  close: () => void;
  done: (links: RiskLink[]) => void;
}) {
  const { teamId, piId } = scope;
  const [candidates, setCandidates] = useState<RiskLink[]>();
  const [error, setError] = useState<string>();
  const [attempt, retry] = useState(0);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [selected, setSelected] = useState(
    () => new Map(links.map((link) => [linkKey(link), link])),
  );
  useEffect(() => {
    const controller = new AbortController();
    api<{ candidates: RiskLink[] }>(
      '/api/pi-brief/risk-link-candidates?' +
        new URLSearchParams({ teamId, piId }),
      controller.signal,
    ).then(
      (result) =>
        !controller.signal.aborted && setCandidates(result.candidates),
      (cause: Error) => !controller.signal.aborted && setError(cause.message),
    );
    return () => controller.abort();
  }, [teamId, piId, attempt]);
  const text = query.trim().toLowerCase();
  const rows = candidates?.filter(
    (row) =>
      (filter === 'All' || kinds[row.targetType].filter === filter) &&
      `${row.keyLabel} ${row.titleLabel}`.toLowerCase().includes(text),
  );
  function toggle(row: RiskLink) {
    const next = new Map(selected);
    if (!next.delete(linkKey(row))) next.set(linkKey(row), row);
    setSelected(next);
  }
  return (
    <MutationDialog
      title="Link items"
      subtitle={'To ' + target}
      busy={false}
      close={close}
      className={`${d.dialog} ${s.linkDialog}`}
    >
      <button
        type="button"
        aria-label="Close"
        className={s.close}
        onClick={close}
      >
        <KumikoIcon name="close" size={20} />
      </button>
      <fieldset>
        <SearchInput
          value={query}
          label="Find an item to link"
          placeholder="Search by ID or title"
          change={setQuery}
        />
        <Segmented
          label="Show"
          className={`${d.segmented} ${s.fullWidth}`}
          options={[
            'All',
            'Features',
            'Stories',
            'Dependencies',
            'Sprints',
          ].map((value) => ({ value, label: value }))}
          value={filter}
          change={(value) => value && setFilter(value)}
        />
        {error ? (
          <p role="alert" className={w.error}>
            {error}
            <button
              type="button"
              onClick={() => {
                setError(undefined);
                retry(attempt + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : !rows ? (
          <p role="status">Loading items…</p>
        ) : rows.length ? (
          <ul aria-label="Items" className={s.candidates}>
            {rows.map((row) => (
              <li key={linkKey(row)}>
                <label>
                  <input
                    type="checkbox"
                    checked={selected.has(linkKey(row))}
                    onChange={() => toggle(row)}
                  />
                  <b>{row.keyLabel}</b>
                  <span title={row.titleLabel}>{row.titleLabel}</span>
                  <small>{kinds[row.targetType].label}</small>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className={s.empty}>
            No items match.
          </p>
        )}
        <footer className={w.dialogFooter}>
          <button type="button" className={w.quiet} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className={w.primary}
            onClick={() => done([...selected.values()])}
          >
            Done
          </button>
        </footer>
      </fieldset>
    </MutationDialog>
  );
}
