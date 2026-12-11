import { getFeaturePastel } from '@/domain/registry/feature-palette';
import {
  formatHighLevelEstimate,
  type RegistryView,
  type FeatureSummary,
} from '@/domain/registry/read-models';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './registry.module.css';

export type FeatureFilters = {
  project: string;
  team: string;
  pi: string;
  search: string;
};

export function FeaturesPanel({
  view,
  filters,
  onChange,
  onReset,
  onCreate,
  onInspect,
  onDelete,
}: {
  view: RegistryView;
  filters: FeatureFilters;
  onChange: (filters: FeatureFilters) => void;
  onReset: () => void;
  onCreate: () => void;
  onInspect: (feature: FeatureSummary) => void;
  onDelete: (feature: FeatureSummary) => void;
}) {
  const search = filters.search.trim().toLowerCase();
  const scoped = view.features.filter(
    (feature) => !filters.project || feature.projectId === filters.project,
  );
  const matches = scoped.filter(
    (feature) =>
      (!filters.team || feature.owningTeamId === filters.team) &&
      (!filters.pi || feature.piId === filters.pi) &&
      (!search ||
        feature.featureKey.toLowerCase().includes(search) ||
        feature.name.toLowerCase().includes(search)),
  );
  const filtered = Boolean(
    filters.project || filters.team || filters.pi || search,
  );
  return (
    <section className={styles.card} aria-label="Features">
      <header className={styles.cardHeader}>
        <h2>Features</h2>
        <button
          type="button"
          className={styles.primary}
          onClick={onCreate}
          disabled={!view.projects.length}
        >
          <KumikoIcon name="add" size={15} /> Create Feature
        </button>
      </header>
      <div className={styles.filters}>
        <label className={styles.fullField}>
          Search Features
          <input
            type="search"
            placeholder="Search by key or title"
            value={filters.search}
            onChange={(event) =>
              onChange({ ...filters, search: event.target.value })
            }
          />
        </label>
        <label>
          Project filter
          <select
            aria-label="Project filter"
            value={filters.project}
            onChange={(event) =>
              onChange({ ...filters, project: event.target.value })
            }
          >
            <option value="">All projects</option>
            {view.projects.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Team filter
          <select
            aria-label="Team filter"
            value={filters.team}
            onChange={(event) =>
              onChange({ ...filters, team: event.target.value })
            }
          >
            <option value="">All Teams</option>
            {view.teams.map(({ id, name, recordStatus }) => (
              <option key={id} value={id}>
                {name}
                {recordStatus === 'archived' ? ' (Archived)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          PI filter
          <select
            aria-label="PI filter"
            value={filters.pi}
            onChange={(event) =>
              onChange({ ...filters, pi: event.target.value })
            }
          >
            <option value="">All PIs</option>
            {view.pis.map(({ id, name, recordStatus }) => (
              <option key={id} value={id}>
                {name}
                {recordStatus === 'archived' ? ' (Archived)' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {matches.length > 0 ? (
        <ul className={styles.featureList}>
          {matches.map((feature) => {
            const pastel = getFeaturePastel(feature.colorToken);
            return (
              <li key={feature.id} className={styles.featureItem}>
                <div className={styles.featureBody}>
                  <div className={styles.featureTitle}>
                    <span
                      className={styles.featureKey}
                      style={{
                        backgroundColor: pastel.bg,
                        borderColor: pastel.border,
                      }}
                    >
                      <span
                        className={styles.swatchDot}
                        style={{ backgroundColor: pastel.swatch }}
                        aria-hidden="true"
                      />
                      {feature.featureKey}
                    </span>
                    <strong>{feature.name}</strong>
                  </div>
                  <div className={styles.chips}>
                    <span className={styles.badge}>{feature.projectName}</span>
                    <span className={styles.badge}>
                      {feature.owningTeamName}
                      {feature.owningTeamStatus === 'archived'
                        ? ' (Archived)'
                        : ''}
                    </span>
                    <span className={styles.badge}>
                      {feature.piName}
                      {feature.piStatus === 'archived' ? ' (Archived)' : ''}
                    </span>
                  </div>
                  <dl className={styles.featureFacts}>
                    {feature.targetDate && (
                      <div>
                        <dt>Target date</dt>
                        <dd>
                          <time dateTime={feature.targetDate}>
                            {feature.targetDate}
                          </time>
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>Current High-Level Estimate</dt>
                      <dd>
                        {feature.currentEstimate
                          ? formatHighLevelEstimate(
                              feature.currentEstimate.estimateValue,
                              feature.currentEstimate.estimateUnit,
                            )
                          : 'No estimate'}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className={styles.itemActions}>
                  <button
                    type="button"
                    aria-label={`Inspect & Edit ${feature.featureKey}`}
                    onClick={() => onInspect(feature)}
                  >
                    Inspect &amp; Edit
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete Feature ${feature.featureKey}`}
                    onClick={() => onDelete(feature)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p>
            {!scoped.length
              ? filters.project
                ? 'No Features in this Project yet.'
                : 'No Features in this ART yet.'
              : 'No Features match these filters.'}
          </p>
          {filtered && (
            <button type="button" onClick={onReset}>
              Reset filters
            </button>
          )}
        </div>
      )}
    </section>
  );
}
