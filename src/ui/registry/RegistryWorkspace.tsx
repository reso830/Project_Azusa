'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  FeatureSummary,
  ProjectSummary,
  RegistryView,
} from '@/domain/registry/read-models';
import { api } from '../organization/controls';
import { SettingsArtPicker } from '../settings/SettingsArtPicker';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { ProjectsPanel } from './ProjectsPanel';
import { FeaturesPanel, type FeatureFilters } from './FeaturesPanel';
import { ProjectModal } from './ProjectModal';
import { FeatureModal } from './FeatureModal';
import { FeatureDetailModal } from './FeatureDetailModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import styles from './registry.module.css';

type Dialog =
  | { type: 'project'; project?: ProjectSummary }
  | { type: 'create-feature' }
  | { type: 'feature'; id: string }
  | {
      type: 'delete';
      target: { id: string; name: string; kind: 'Project' | 'Feature' };
    };

const allFeatures: FeatureFilters = {
  project: '',
  team: '',
  pi: '',
  search: '',
};

export function RegistryWorkspace() {
  const { loading, selected } = useOrganizationContext();
  const [initial, setInitial] = useState<string>();
  if (initial === undefined && !loading) setInitial(selected.train?.id ?? '');
  if (initial === undefined) return <p role="status">Loading registry…</p>;
  return <Registry initialTrainId={initial} />;
}

function Registry({ initialTrainId }: { initialTrainId: string }) {
  const [scope, setScope] = useState(initialTrainId);
  const [filters, setFilters] = useState(allFeatures);
  const [dialog, setDialog] = useState<Dialog>();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    scope: string;
    view?: RegistryView;
    error?: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    const path = scope
      ? `/api/registry?trainId=${encodeURIComponent(scope)}`
      : '/api/registry';
    void api<RegistryView>(path, controller.signal).then(
      (view) => {
        if (!controller.signal.aborted) setResult({ scope, view });
      },
      (error: Error) => {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            scope,
            error: error.message,
            view: previous?.view,
          }));
      },
    );
    return () => controller.abort();
  }, [scope, revision]);

  function selectArt(id: string) {
    setScope(id);
    setFilters(allFeatures);
  }
  const refresh = () => setRevision((value) => value + 1);
  const close = () => setDialog(undefined);
  const current = result?.scope === scope ? result : undefined;
  const view = current?.error ? undefined : current?.view;
  const art = view?.trains.find(({ id }) => id === view.selectedTrainId);
  const selectedFilters = {
    ...filters,
    project: view?.projects.some(({ id }) => id === filters.project)
      ? filters.project
      : '',
    team: view?.teams.some(({ id }) => id === filters.team) ? filters.team : '',
    pi: view?.pis.some(({ id }) => id === filters.pi) ? filters.pi : '',
  };

  return (
    <>
      {result?.view?.trains.length ? (
        <div className={styles.artBar}>
          <span aria-hidden="true">ART</span>
          <SettingsArtPicker
            arts={result.view.trains}
            value={scope || view?.selectedTrainId || ''}
            onChange={selectArt}
          />
        </div>
      ) : null}
      {!current && <p role="status">Loading registry…</p>}
      {current?.error && (
        <div className={styles.empty}>
          <p role="alert">{current.error}</p>
          <button type="button" onClick={refresh}>
            Retry
          </button>
          {scope && (
            <button type="button" onClick={() => selectArt('')}>
              Use default ART
            </button>
          )}
        </div>
      )}
      {view && !art && !current?.error && (
        <div className={styles.empty}>
          <p>No active ARTs are available.</p>
          <Link href="/settings/organization/arts-and-teams">
            Settings › ARTs and teams
          </Link>
        </div>
      )}
      {view && art && (
        <div className={styles.columns}>
          <ProjectsPanel
            projects={view.projects}
            selected={selectedFilters.project}
            onSelect={(project) => setFilters({ ...selectedFilters, project })}
            onCreate={() => setDialog({ type: 'project' })}
            onEdit={(project) => setDialog({ type: 'project', project })}
            onDelete={(project) =>
              setDialog({
                type: 'delete',
                target: { id: project.id, name: project.name, kind: 'Project' },
              })
            }
          />
          <FeaturesPanel
            view={view}
            filters={selectedFilters}
            onChange={setFilters}
            onReset={() => setFilters(allFeatures)}
            onCreate={() => setDialog({ type: 'create-feature' })}
            onInspect={(feature: FeatureSummary) =>
              setDialog({ type: 'feature', id: feature.id })
            }
            onDelete={(feature) =>
              setDialog({
                type: 'delete',
                target: {
                  id: feature.id,
                  name: `${feature.featureKey} ${feature.name}`,
                  kind: 'Feature',
                },
              })
            }
          />
          {dialog?.type === 'project' && (
            <ProjectModal
              art={art}
              project={dialog.project}
              close={close}
              onSaved={refresh}
            />
          )}
          {dialog?.type === 'create-feature' && (
            <FeatureModal
              artName={art.name}
              view={view}
              project={selectedFilters.project}
              close={close}
              onSaved={refresh}
            />
          )}
          {dialog?.type === 'feature' && (
            <FeatureDetailModal
              key={dialog.id}
              id={dialog.id}
              artName={art.name}
              view={view}
              close={close}
              onSaved={refresh}
            />
          )}
          {dialog?.type === 'delete' && (
            <DeleteConfirmModal
              target={dialog.target}
              close={close}
              onSaved={refresh}
            />
          )}
        </div>
      )}
    </>
  );
}
