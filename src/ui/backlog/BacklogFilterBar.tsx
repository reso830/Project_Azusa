'use client';

import type { BacklogFilterOptions } from '@/domain/backlog';
import { WorkItemSelect } from '../registry/WorkItemPickers';
import styles from './backlog.module.css';

export type BacklogFilters = {
  search: string;
  type: string;
  featureId: string;
  ownerId: string;
  stateId: string;
  blockedOnly: boolean;
};

export const emptyBacklogFilters: BacklogFilters = {
  search: '',
  type: '',
  featureId: '',
  ownerId: '',
  stateId: '',
  blockedOnly: false,
};

export function BacklogFilterBar({
  filters,
  options,
  onChange,
}: {
  filters: BacklogFilters;
  options: BacklogFilterOptions;
  onChange: (filters: BacklogFilters) => void;
}) {
  const choices = [
    [
      'type',
      'Type',
      [
        { id: 'story', name: 'Story' },
        { id: 'bug', name: 'Bug' },
      ],
    ],
    [
      'featureId',
      'Feature',
      [
        { id: 'none', name: 'No feature' },
        ...options.features.map((feature) => ({
          id: feature.id,
          name: `${feature.featureKey} ${feature.name}`,
          color: feature.color,
        })),
      ],
    ],
    [
      'ownerId',
      'Owner',
      [
        { id: 'unassigned', name: 'Unassigned' },
        ...options.owners.map((owner) => ({
          id: owner.id,
          name: owner.fullName,
          color: owner.avatarColor,
          initials: owner.initials,
        })),
      ],
    ],
    [
      'stateId',
      'State',
      options.states.map(({ id, name, color }) => ({
        id,
        name,
        color,
        dot: true,
      })),
    ],
  ] as const;
  return (
    <div className={styles.filters} aria-label="Backlog filters" role="group">
      <label className={styles.search}>
        Search
        <input
          type="search"
          placeholder="Search by key or title"
          value={filters.search}
          onChange={(event) =>
            onChange({ ...filters, search: event.target.value })
          }
        />
      </label>
      {choices.map(([key, label, values]) => (
        <div className={styles.filterPicker} key={key}>
          <WorkItemSelect
            label={label}
            variant="header"
            value={filters[key]}
            disabled={false}
            options={[{ id: '', name: 'All' }, ...values]}
            onChange={(id) => onChange({ ...filters, [key]: id })}
          />
        </div>
      ))}
      <label className={styles.blockedFilter}>
        <input
          type="checkbox"
          checked={filters.blockedOnly}
          onChange={(event) =>
            onChange({ ...filters, blockedOnly: event.target.checked })
          }
        />
        Blocked
      </label>
      {Object.values(filters).some(Boolean) && (
        <button
          type="button"
          className={styles.clear}
          onClick={() => onChange(emptyBacklogFilters)}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
