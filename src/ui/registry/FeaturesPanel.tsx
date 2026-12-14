'use client';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { useState } from 'react';
import Link from 'next/link';
import {
  formatHighLevelEstimate,
  type FeatureSummary,
  type ProjectSummary,
  type RegistryView,
} from '@/domain/registry/read-models';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import { KumikoIcon } from '../icons/KumikoIcon';
import { RegistryMenu } from './RegistryMenu';
import { ProjectActions } from './ProjectsPanel';
import styles from './registry.module.css';

export type FeatureFilters = {
  search: string;
  project: string;
  team: string;
  pi: string;
};
const columns = [
  ['featureKey', 'Key'],
  ['name', 'Feature'],
  ['projectName', 'Project'],
  ['owningTeamName', 'Team'],
  ['piName', 'PI'],
  ['targetDate', 'Target'],
] as const;
type SortField = (typeof columns)[number][0];
const compare = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
  .compare;
const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
export function shortRegistryDate(date: string) {
  return dateFormat.format(new Date(date));
}

export function FeatureKey({
  feature,
}: {
  feature: Pick<FeatureSummary, 'featureKey' | 'colorToken'>;
}) {
  const { bg, border } = getFeaturePastel(feature.colorToken);
  return (
    <span
      className={styles.keyChip}
      title={feature.featureKey}
      style={{ backgroundColor: bg, borderColor: border }}
    >
      {feature.featureKey}
    </span>
  );
}

function Filter({
  name,
  field,
  options,
  filters,
  onChange,
}: {
  name: string;
  field: 'project' | 'team' | 'pi';
  options: readonly { id: string; name: string; recordStatus?: string }[];
  filters: FeatureFilters;
  onChange: (filters: FeatureFilters) => void;
}) {
  const active = options.find(({ id }) => id === filters[field]);
  return (
    <RegistryMenu
      label={`${name} ${active?.name ?? 'All'}`}
      className={field === 'project' ? styles.projectFilter : styles.filterPill}
      trigger={
        <>
          <span>{name}</span> <b>{active?.name ?? 'All'}</b>
          <KumikoIcon name="chevron" size={13} />
        </>
      }
    >
      {(close) =>
        [{ id: '', name: 'All', recordStatus: undefined }, ...options].map(
          ({ id, name, recordStatus }) => (
            <button
              key={id}
              aria-pressed={filters[field] === id}
              onClick={() => {
                close();
                onChange({ ...filters, [field]: id });
              }}
            >
              {name}
              {recordStatus === 'archived' && ' (Archived)'}
              {filters[field] === id && <KumikoIcon name="check" size={14} />}
            </button>
          ),
        )
      }
    </RegistryMenu>
  );
}

export function FeaturesPanel({
  view,
  filters,
  reason,
  onChange,
  onReset,
  onCreate,
  onInspect,
  onEstimate,
  onDelete,
  onEditProject,
  onDeleteProject,
}: {
  view: RegistryView;
  filters: FeatureFilters;
  reason?: string;
  onChange: (filters: FeatureFilters) => void;
  onReset: () => void;
  onCreate: () => void;
  onInspect: (feature: FeatureSummary) => void;
  onEstimate: (feature: FeatureSummary) => void;
  onDelete: (feature: FeatureSummary) => void;
  onEditProject: (project: ProjectSummary) => void;
  onDeleteProject: (project: ProjectSummary) => void;
}) {
  const [sort, setSort] = useState<{ field: SortField; descending: boolean }>({
    field: 'featureKey',
    descending: false,
  });
  const query = filters.search.trim().toLowerCase();
  const project = view.projects.find(({ id }) => filters.project === id);
  const filtered = view.features
    .filter(
      (feature) =>
        (!project || feature.projectId === project.id) &&
        (!filters.team || feature.owningTeamId === filters.team) &&
        (!filters.pi || feature.piId === filters.pi) &&
        (!query ||
          feature.featureKey.toLowerCase().includes(query) ||
          feature.name.toLowerCase().includes(query)),
    )
    .sort(
      (a, b) =>
        (sort.descending ? -1 : 1) *
        (compare(a[sort.field] ?? '', b[sort.field] ?? '') ||
          compare(a.featureKey, b.featureKey)),
    );
  const hasFilters = Boolean(filters.team || filters.pi || query);
  const noPi = !view.pis.some((pi) => pi.recordStatus === 'active');
  const visibleColumns = columns.filter(
    ([field]) => !project || field !== 'projectName',
  );
  const classes: Partial<Record<SortField, string>> = {
    projectName: styles.projectColumn,
    owningTeamName: styles.teamColumn,
    targetDate: styles.targetColumn,
  };
  return (
    <section
      className={`${styles.card} ${styles.featuresCard}`}
      aria-labelledby="registry-features"
    >
      <div className={styles.featureHeader}>
        <div>
          <div className={styles.featureHeading}>
            {project && (
              <i
                aria-hidden="true"
                style={{ backgroundColor: project.color }}
              />
            )}
            <h2 id="registry-features">{project?.name ?? 'All features'}</h2>
            <span className={styles.mono}>
              {project?.featureCount ?? view.features.length}
            </span>
            {project && (
              <ProjectActions
                project={project}
                onEdit={onEditProject}
                onDelete={onDeleteProject}
              />
            )}
            {project && (
              <Link
                className={styles.linkButton}
                href={`/work-items?projectId=${encodeURIComponent(project.id)}`}
              >
                View work items
              </Link>
            )}
          </div>
          {project?.description && <p>{project.description}</p>}
          {!!project?.participatingTeams.length && (
            <div
              className={styles.chips}
              aria-label="Teams on this project"
              role="group"
            >
              <GlossaryTerm termId="participating-teams">Teams</GlossaryTerm>
              {project.participatingTeams.map((team) => (
                <span key={team.id}>
                  {team.name}
                  {team.recordStatus === 'archived' ? ' (Archived)' : ''}
                </span>
              ))}
            </div>
          )}
        </div>
        {view.projects.length > 0 && (
          <div className={styles.filters}>
            <label className={styles.filterSearch}>
              <KumikoIcon name="search" size={15} />
              <input
                type="search"
                aria-label="Search features by key or title"
                placeholder="Search key or title"
                value={filters.search}
                onChange={(event) =>
                  onChange({ ...filters, search: event.target.value })
                }
              />
            </label>
            <Filter
              name="Project"
              field="project"
              options={view.projects}
              filters={filters}
              onChange={onChange}
            />
            <Filter
              name="Team"
              field="team"
              options={view.teams}
              filters={filters}
              onChange={onChange}
            />
            <Filter
              name="PI"
              field="pi"
              options={view.pis}
              filters={filters}
              onChange={onChange}
            />
            {(hasFilters || project) && (
              <button className={styles.linkButton} onClick={onReset}>
                Clear
              </button>
            )}
          </div>
        )}
      </div>
      {view.projects.length > 0 && noPi && (
        <p className={styles.noPi}>
          No active PI.{' '}
          <Link href="/settings/organization/iterations">
            Settings › Iterations
          </Link>
        </p>
      )}
      {filtered.length === 0 ? (
        <div className={styles.empty}>
          {!view.projects.length ? (
            <p>Start with a project</p>
          ) : hasFilters ? (
            <>
              <p>No features match</p>
              <button className={styles.linkButton} onClick={onReset}>
                Clear filters
              </button>
            </>
          ) : (
            <>
              <p>No features in {project?.name ?? 'this ART'} yet</p>
              <button
                className={styles.primary}
                onClick={onCreate}
                disabled={!!reason}
                title={reason}
              >
                + Feature
              </button>
            </>
          )}
        </div>
      ) : (
        <table
          className={`${styles.featureTable} ${project ? styles.singleProject : ''}`}
        >
          <thead>
            <tr>
              {visibleColumns.map(([field, label]) => (
                <th
                  key={field}
                  scope="col"
                  className={classes[field]}
                  aria-sort={
                    field === sort.field
                      ? sort.descending
                        ? 'descending'
                        : 'ascending'
                      : undefined
                  }
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort({
                        field,
                        descending: field === sort.field && !sort.descending,
                      })
                    }
                  >
                    {label}
                    {field === sort.field && (
                      <span aria-hidden="true">
                        {sort.descending ? ' ⌄' : ' ⌃'}
                      </span>
                    )}
                  </button>
                </th>
              ))}
              <th scope="col" className={styles.estimateColumn}>
                <GlossaryTerm termId="high-level-estimate">
                  High-Level Estimate
                </GlossaryTerm>
              </th>
              <th scope="col">
                <span className={styles.visuallyHidden}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((feature) => (
              <tr key={feature.id}>
                <td>
                  <FeatureKey feature={feature} />
                </td>
                <td>
                  <button
                    type="button"
                    className={styles.featureName}
                    onClick={() => onInspect(feature)}
                  >
                    {feature.name}
                  </button>
                  <span className={styles.rowSub}>
                    {!project && (
                      <span className={styles.subProject}>
                        {feature.projectName}
                      </span>
                    )}
                    <span className={styles.subMobile}>
                      {!project && ' · '}
                      {feature.owningTeamName}
                      {feature.owningTeamStatus === 'archived' && ' (Archived)'}
                      {feature.targetDate &&
                        ` · ${shortRegistryDate(feature.targetDate)}`}
                    </span>
                  </span>
                </td>
                {!project && (
                  <td className={styles.projectColumn}>
                    <span className={styles.projectLabel}>
                      <i
                        aria-hidden="true"
                        style={{ backgroundColor: feature.projectColor }}
                      />
                      {feature.projectName}
                    </span>
                  </td>
                )}
                <td className={styles.teamColumn}>
                  {feature.owningTeamName}
                  {feature.owningTeamStatus === 'archived' && ' (Archived)'}
                </td>
                <td className={styles.mono}>
                  {feature.piName}
                  {feature.piStatus === 'archived' && ' (Archived)'}
                </td>
                <td className={`${styles.targetColumn} ${styles.mono}`}>
                  {feature.targetDate ? (
                    shortRegistryDate(feature.targetDate)
                  ) : (
                    <span title="No target date" aria-label="No target date">
                      —
                    </span>
                  )}
                </td>
                <td className={`${styles.estimateColumn} ${styles.mono}`}>
                  {feature.currentEstimate ? (
                    <span
                      title={`Current High-Level Estimate · Revision ${feature.currentEstimate.revisionNumber} of ${feature.estimateRevisionCount}`}
                    >
                      {formatHighLevelEstimate(
                        feature.currentEstimate.estimateValue,
                        feature.currentEstimate.estimateUnit,
                      )}
                    </span>
                  ) : (
                    <span title="No estimate" aria-label="No estimate">
                      —
                    </span>
                  )}
                </td>
                <td>
                  <RegistryMenu
                    className={styles.rowActions}
                    label={`Actions for ${feature.featureKey}`}
                  >
                    {(close) => (
                      <>
                        <button
                          onClick={() => {
                            close();
                            onInspect(feature);
                          }}
                        >
                          Edit feature
                        </button>
                        <button
                          onClick={() => {
                            close();
                            onEstimate(feature);
                          }}
                        >
                          Add estimate revision
                        </button>
                        <button
                          className={styles.deleteAction}
                          onClick={() => {
                            close();
                            onDelete(feature);
                          }}
                        >
                          Delete feature
                        </button>
                      </>
                    )}
                  </RegistryMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
