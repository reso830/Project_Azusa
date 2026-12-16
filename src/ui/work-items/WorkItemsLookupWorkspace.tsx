'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import type { RegistryView } from '@/domain/registry/read-models';
import type { WorkItemSummary } from '@/domain/work-items/read-models';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api } from '../organization/controls';
import { WorkItemSelect, type PickerOption } from '../registry/WorkItemPickers';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { NewWorkItemModal } from './NewWorkItemModal';
import { readDevelopmentCategories } from './WorkItemActionForm';
import { WorkItemModal } from './WorkItemModal';
import styles from './work-items.module.css';

type Filters = {
  q: string;
  teamId: string;
  projectId: string;
  itemType: string;
  stateId: string;
  includeRemoved: boolean;
};
type Result = {
  items: WorkItemSummary[];
  filters: {
    teams: PickerOption[];
    projects: PickerOption[];
    states: PickerOption[];
  };
};
const empty: Filters = {
  q: '',
  teamId: '',
  projectId: '',
  itemType: '',
  stateId: '',
  includeRemoved: false,
};
const types = [
  { id: 'story', name: 'Story' },
  { id: 'bug', name: 'Bug' },
];
const allOptions = { teams: [], projects: [], states: [] };

export function WorkItemsLookupWorkspace({ projectId }: { projectId: string }) {
  const [filters, setFilters] = useState({ ...empty, projectId });
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const [create, setCreate] = useState(false);
  const [open, setOpen] = useState<string>();
  const [createdKey, setCreatedKey] = useState('');
  const [setup, setSetup] = useState<'art' | 'category'>();
  const { selected, loading } = useOrganizationContext();
  const trainId = selected.train?.id;
  const query = useMemo(() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters))
      if (value) params.set(key, String(value).trim());
    return params.toString();
  }, [filters]);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      api<Result>(`/api/work-items?${query}`, controller.signal).then(
        (next) => {
          if (!controller.signal.aborted) {
            setResult(next);
            setError('');
          }
        },
        (cause: Error) => {
          if (!controller.signal.aborted) setError(cause.message);
        },
      );
    }, 140);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, revision]);
  useEffect(() => {
    if (loading) return;
    const controller = new AbortController();
    void api<RegistryView>(
      trainId ? `/api/registry?trainId=${trainId}` : '/api/registry',
      controller.signal,
    )
      .then(async (view) => {
        const art =
          view.trains.find(
            (row) =>
              row.id === view.selectedTrainId && row.recordStatus === 'active',
          ) ??
          view.trains.find(({ recordStatus }) => recordStatus === 'active');
        const need = !art
          ? 'art'
          : (await readDevelopmentCategories(art.id, controller.signal)).length
            ? undefined
            : 'category';
        if (!controller.signal.aborted) setSetup(need);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSetup(undefined);
      });
    return () => controller.abort();
  }, [loading, trainId, revision]);

  const choices = result?.filters ?? allOptions;
  const filtered = Object.values(filters).some(Boolean);
  function select(field: keyof Filters, value: string | boolean) {
    setFilters((previous) => ({ ...previous, [field]: value }));
  }
  function closeItem() {
    setOpen(undefined);
    refresh((value) => value + 1);
  }
  return (
    <section className={styles.lookup} aria-labelledby="work-items-title">
      <header className={styles.lookupHeading}>
        <h1 id="work-items-title">Work items</h1>
        <button
          type="button"
          className={styles.primary}
          onClick={() => {
            setCreatedKey('');
            setCreate(true);
          }}
        >
          <KumikoIcon name="add" size={15} />
          Work item
        </button>
      </header>
      <div className={styles.filters}>
        <label>
          Search
          <input
            type="search"
            placeholder="Search by key or title"
            value={filters.q}
            onChange={(event) => select('q', event.target.value)}
          />
        </label>
        {(
          [
            ['teamId', 'Team', choices.teams],
            ['projectId', 'Project', choices.projects],
            ['itemType', 'Type', types],
            ['stateId', 'State', choices.states],
          ] as const
        ).map(([key, label, options]) => (
          <WorkItemSelect
            key={key}
            label={label}
            variant="header"
            disabled={false}
            value={filters[key]}
            options={[{ id: '', name: 'All' }, ...options]}
            onChange={(id) => select(key, id)}
          />
        ))}
        <label className={styles.showRemoved}>
          <input
            type="checkbox"
            checked={filters.includeRemoved}
            onChange={(event) => select('includeRemoved', event.target.checked)}
          />
          Show removed
        </label>
        {filtered && (
          <button
            type="button"
            className={styles.quiet}
            onClick={() => setFilters(empty)}
          >
            Clear filters
          </button>
        )}
      </div>
      {createdKey && <p role="status">{createdKey} created.</p>}
      {error && (
        <div role="alert" className={styles.error}>
          {error}{' '}
          <button type="button" onClick={() => refresh((value) => value + 1)}>
            Retry
          </button>
        </div>
      )}
      {!result && !error && <p role="status">Loading work items…</p>}
      {result &&
        (result.items.length ? (
          <div className={styles.lookupTable}>
            <table aria-label="Work items">
              <thead>
                <tr>
                  {[
                    'Key',
                    'Title',
                    'Project',
                    'Feature',
                    'Team',
                    'State',
                    'Size',
                    'Owner',
                  ].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.id} onClick={() => setOpen(item.id)}>
                    <td>
                      <span
                        className={styles.lookupKey}
                        style={{ borderColor: item.categoryColor }}
                      >
                        {item.workItemKey}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.lookupTitle}
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpen(item.id);
                        }}
                        aria-label={`Open ${item.workItemKey}: ${item.title}`}
                      >
                        {item.title}
                      </button>
                    </td>
                    <td>{item.projectName}</td>
                    <td>
                      {item.featureKey ? (
                        <span
                          className={styles.lookupPill}
                          style={{
                            backgroundColor: item.featureColorToken
                              ? getFeaturePastel(item.featureColorToken).bg
                              : undefined,
                          }}
                        >
                          {item.featureKey} · {item.featureName}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{item.teamName}</td>
                    <td>
                      <span className={styles.lookupPill}>
                        {item.isRemoved ? 'Removed' : (item.state?.name ?? '—')}
                      </span>
                    </td>
                    <td>{item.sizeSp !== null ? `${item.sizeSp} SP` : '—'}</td>
                    <td>{item.ownerName ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.lookupEmpty}>
            {filtered ? (
              <p>No work items match these filters.</p>
            ) : setup ? (
              <p>
                {setup === 'art'
                  ? 'Create an active ART and Team to get started.'
                  : 'Configure an active development category before creating work items.'}{' '}
                <Link
                  href={
                    setup === 'art'
                      ? '/settings/organization/arts-and-teams'
                      : '/settings/art/work-categories'
                  }
                >
                  Open Settings
                </Link>
              </p>
            ) : (
              <p>No work items yet.</p>
            )}
          </div>
        ))}
      {create && (
        <NewWorkItemModal
          projectId={filters.projectId || undefined}
          close={() => setCreate(false)}
          created={(item, another) => {
            setCreatedKey(item.workItemKey);
            refresh((value) => value + 1);
            if (!another) {
              setCreate(false);
              setOpen(item.id);
            }
          }}
        />
      )}
      {open && <WorkItemModal workItemId={open} onClose={closeItem} />}
    </section>
  );
}
