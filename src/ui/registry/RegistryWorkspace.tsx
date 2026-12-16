'use client';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import type {
  FeatureSummary,
  ProjectSummary,
  RegistryView,
} from '@/domain/registry/read-models';
import { api } from '../organization/controls';
import { KumikoIcon } from '../icons/KumikoIcon';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { ProjectsPanel } from './ProjectsPanel';
import { FeaturesPanel, type FeatureFilters } from './FeaturesPanel';
import { NewWorkItemModal } from '../work-items/NewWorkItemModal';
import { WorkItemModal } from '../work-items/WorkItemModal';
import { ProjectModal } from './ProjectModal';
import { FeatureModal } from './FeatureModal';
import { FeatureDetailModal } from './FeatureDetailModal';
import { EstimateRevisionModal } from './EstimateRevisionModal';
import { DeleteConfirmModal, type DeleteTarget } from './DeleteConfirmModal';
import { RegistryToast } from './RegistryToast';
import { RegistryErrorBox } from './RegistryErrorBox';
import { RegistryMenu } from './RegistryMenu';
import styles from './registry.module.css';

type Dialog =
  | { type: 'project'; project?: ProjectSummary }
  | { type: 'create-feature' }
  | { type: 'create-work-item' }
  | { type: 'work-item'; id: string }
  | { type: 'feature'; feature: FeatureSummary }
  | { type: 'estimate'; feature: FeatureSummary }
  | { type: 'delete'; target: DeleteTarget };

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
  return initial === undefined ? (
    <>
      <h1>Projects &amp; features</h1>
      <p role="status">Loading registry…</p>
    </>
  ) : (
    <Registry
      initialTrainId={initial}
      globalArt={selected.train?.name}
      globalId={selected.train?.id}
    />
  );
}

function Registry({
  initialTrainId,
  globalArt,
  globalId,
}: {
  initialTrainId: string;
  globalArt?: string;
  globalId?: string;
}) {
  const [scope, setScope] = useState(initialTrainId);
  const [filters, setFilters] = useState(allFeatures);
  const [dialog, setDialog] = useState<Dialog>();
  const [revision, setRevision] = useState(0);
  const [toast, setToast] = useState<{ message: string; key?: string }>();
  const dismissToast = useCallback(() => setToast(undefined), []);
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
  const saved = (message: string, key?: string) => {
    setToast({ message, key });
    refresh();
  };
  const close = () => setDialog(undefined);
  const current = result?.scope === scope ? result : undefined;
  const view = current?.error ? undefined : current?.view;
  const art = view?.trains.find(({ id }) => id === view.selectedTrainId);
  const arts = result?.view?.trains ?? [];
  const activeArt = arts.find(
    ({ id }) => id === (scope || view?.selectedTrainId),
  );
  const away = Boolean(activeArt && globalId && activeArt.id !== globalId);
  const slot =
    typeof document === 'undefined'
      ? null
      : document.getElementById('registry-art-slot');
  const tip =
    away && globalArt
      ? `Browsing ${activeArt?.name}. Your team, PI and Sprint stay in ${globalArt}.`
      : 'Browse another ART. Your team, PI and Sprint stay as they are.';
  const selectedFilters = {
    ...filters,
    project: view?.projects.some(({ id }) => id === filters.project)
      ? filters.project
      : '',
    team: view?.teams.some(({ id }) => id === filters.team) ? filters.team : '',
    pi: view?.pis.some(({ id }) => id === filters.pi) ? filters.pi : '',
  };
  const chooseProject = (project: string) =>
    setFilters({ ...selectedFilters, project });
  const newProject = () => setDialog({ type: 'project' });
  const newFeature = () => setDialog({ type: 'create-feature' });
  const editProject = (project: ProjectSummary) =>
    setDialog({ type: 'project', project });
  const deleteProject = (project: ProjectSummary) =>
    setDialog({ type: 'delete', target: { project } });
  const deleteFeature = (feature: FeatureSummary) =>
    setDialog({ type: 'delete', target: { feature } });
  const reason = !view?.projects.length
    ? 'Create a project first. Every feature belongs to one.'
    : !view.pis.some((pi) => pi.recordStatus === 'active')
      ? `${art?.name} has no active PI yet, so a feature has nowhere to go.`
      : !view.teams.some((team) => team.recordStatus === 'active')
        ? `${art?.name} has no active team yet.`
        : undefined;
  const feedback = toast && (
    <RegistryToast toast={toast} dismiss={dismissToast} />
  );
  return (
    <>
      {slot &&
        activeArt &&
        createPortal(
          <RegistryMenu
            label={`ART: ${activeArt.name}. Switch ART`}
            className={`${styles.artPicker} ${away ? styles.browsing : ''}`}
            trigger={
              <span title={tip}>
                {activeArt.name} <KumikoIcon name="chevron" size={13} />
              </span>
            }
          >
            {(dismiss) => (
              <>
                <strong className={styles.menuHeading}>ARTs</strong>
                {arts.map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    aria-pressed={activeArt.id === option.id}
                    onClick={() => {
                      dismiss();
                      selectArt(option.id);
                    }}
                  >
                    <span>{option.name}</span>
                    {activeArt.id === option.id ? (
                      <KumikoIcon name="check" size={15} />
                    ) : option.id === globalId ? (
                      <small>Team ART</small>
                    ) : null}
                  </button>
                ))}
              </>
            )}
          </RegistryMenu>,
          slot,
        )}
      <div className={styles.titleRow}>
        <h1>Projects &amp; features</h1>
        {art && (
          <RegistryMenu
            label="New"
            className={styles.newMenu}
            trigger={
              <>
                + New <KumikoIcon name="chevron" size={16} />
              </>
            }
          >
            {(dismiss) => (
              <>
                <button
                  type="button"
                  aria-disabled={!!reason}
                  onClick={() => {
                    if (!reason) {
                      dismiss();
                      newFeature();
                    }
                  }}
                >
                  New feature{reason && <small>{reason}</small>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismiss();
                    newProject();
                  }}
                >
                  New project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismiss();
                    setDialog({ type: 'create-work-item' });
                  }}
                >
                  New work item
                </button>
              </>
            )}
          </RegistryMenu>
        )}
      </div>
      {!current && <p role="status">Loading registry…</p>}
      {current?.error && (
        <div className={styles.empty}>
          <RegistryErrorBox message={current.error} />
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
      {view && !art && (
        <div className={styles.empty}>
          <p>No active ARTs are available.</p>
          <Link href="/settings/organization/arts-and-teams">
            Settings › ARTs and teams
          </Link>
        </div>
      )}
      {view && art && (
        <>
          <div className={styles.columns}>
            <ProjectsPanel
              artName={art.name}
              projects={view.projects}
              selected={selectedFilters.project}
              onSelect={chooseProject}
              onCreate={newProject}
              onEdit={editProject}
              onDelete={deleteProject}
            />
            <FeaturesPanel
              view={view}
              filters={selectedFilters}
              reason={reason}
              onChange={setFilters}
              onReset={() => setFilters(allFeatures)}
              onCreate={newFeature}
              onInspect={(feature) => setDialog({ type: 'feature', feature })}
              onEstimate={(feature) => setDialog({ type: 'estimate', feature })}
              onDelete={deleteFeature}
              onEditProject={editProject}
              onDeleteProject={deleteProject}
            />
          </div>
          {dialog?.type === 'project' && (
            <ProjectModal
              art={art}
              project={dialog.project}
              close={close}
              onSaved={saved}
            />
          )}
          {dialog?.type === 'create-feature' && (
            <FeatureModal
              view={view}
              project={selectedFilters.project}
              close={close}
              onSaved={saved}
            />
          )}
          {dialog?.type === 'create-work-item' && (
            <NewWorkItemModal
              trainId={art.id}
              projectId={selectedFilters.project || undefined}
              close={close}
              created={(item, another) => {
                if (another)
                  setToast({ message: 'created.', key: item.workItemKey });
                else setDialog({ type: 'work-item', id: item.id });
              }}
            />
          )}
          {dialog?.type === 'work-item' && (
            <WorkItemModal workItemId={dialog.id} onClose={close} />
          )}
          {dialog?.type === 'feature' && (
            <FeatureDetailModal
              key={dialog.feature.id}
              id={dialog.feature.id}
              artName={art.name}
              view={view}
              close={close}
              onSaved={saved}
              onDelete={deleteFeature}
              feedback={feedback}
            />
          )}
          {dialog?.type === 'estimate' && (
            <EstimateRevisionModal
              feature={dialog.feature}
              close={close}
              saved={(feature) =>
                saved('Estimate revision added', feature.featureKey)
              }
            />
          )}
          {dialog?.type === 'delete' && (
            <DeleteConfirmModal
              target={dialog.target}
              view={view}
              close={close}
              onSaved={saved}
              refresh={refresh}
              showFeatures={(id) => setFilters({ ...allFeatures, project: id })}
            />
          )}
        </>
      )}
      {dialog?.type !== 'feature' && feedback}
    </>
  );
}
