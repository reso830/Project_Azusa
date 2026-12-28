'use client';
import { useState, type FormEvent } from 'react';
import type {
  FeatureSummary,
  ProjectSummary,
  RegistryView,
} from '@/domain/registry/read-models';
import { useFeatureImpact } from '../features/FeatureImpactConfirmModal';
import { api, ApiRequestError, MutationDialog } from '../organization/controls';
import { AffectedBriefItems } from '../pi-brief/BriefImpact';
import { RegistryErrorBox } from './RegistryErrorBox';
import { FeatureKey } from './FeaturesPanel';
import { useRegistryAction } from './registry-form';
import styles from './registry.module.css';

export type DeleteTarget =
  { project: ProjectSummary } | { feature: FeatureSummary };

export function DeleteConfirmModal({
  target,
  view,
  close,
  onSaved,
  showFeatures,
  refresh,
}: {
  target: DeleteTarget;
  view: RegistryView;
  close: () => void;
  onSaved: (message: string, key?: string) => void;
  showFeatures: (id: string) => void;
  refresh: () => void;
}) {
  const project = 'project' in target ? target.project : undefined;
  const feature = 'feature' in target ? target.feature : undefined;
  const [destination, setDestination] = useState('');
  const action = useRegistryAction();
  const record = (project ?? feature)!;
  const impact = useFeatureImpact(record.id, feature ? 'action=delete' : '');
  const owned = view.features.filter((row) => row.projectId === project?.id);
  const blocked = owned.length > 0;
  const targets = view.projects.filter((row) => row.id !== project?.id);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await action.run(async () => {
      if (blocked) {
        return api<{ moved: number }>(
          `/api/registry/projects/${record.id}/move-features`,
          undefined,
          'POST',
          { targetProjectId: destination },
        );
      }
      try {
        await api(
          `/api/registry/${project ? 'projects' : 'features'}/${record.id}`,
          undefined,
          'DELETE',
          impact.preview && {
            expectedImpactPreviewRevision: impact.preview.previewRevision,
          },
        );
      } catch (error) {
        if (
          project &&
          error instanceof Error &&
          error.message.includes('Features')
        )
          refresh();
        if (feature && error instanceof ApiRequestError && error.status === 409)
          impact.refresh();
        throw error;
      }
      return { moved: undefined };
    });
    if (result) {
      onSaved(
        result.moved === undefined
          ? `${record.name} deleted`
          : `Moved ${result.moved} ${result.moved === 1 ? 'feature' : 'features'}`,
        feature?.featureKey,
      );
      close();
    }
  }
  const count = owned.length;
  return (
    <MutationDialog
      title={
        blocked ? (
          `${record.name} still has features`
        ) : (
          <span className={styles.dialogTitle}>
            {feature && <FeatureKey feature={feature} />}Delete{' '}
            {feature && `${feature.featureKey} `}
            {record.name}?
          </span>
        )
      }
      className={styles.dialog}
      busy={action.busy}
      close={close}
    >
      <form onSubmit={submit}>
        <fieldset disabled={action.busy}>
          {blocked ? (
            <>
              <p>
                Move its {count} {count === 1 ? 'feature' : 'features'} to
                another project, then delete {record.name}.
              </p>
              <ul className={styles.moveList}>
                {owned.slice(0, 5).map((row) => (
                  <li key={row.id}>
                    <span className={styles.mono}>{row.featureKey}</span>
                    {row.name}
                  </li>
                ))}
              </ul>
              {count > 5 && <p>and {count - 5} more</p>}
              <label>
                Move them to
                <select
                  aria-label="Move them to"
                  value={destination}
                  onChange={(event) => setDestination(event.target.value)}
                  required
                >
                  <option value="">
                    {targets.length
                      ? 'Choose a project'
                      : 'Create another project first'}
                  </option>
                  {targets.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <p>
              {feature
                ? `This permanently deletes the feature and its ${feature.estimateRevisionCount} estimate ${feature.estimateRevisionCount === 1 ? 'revision' : 'revisions'}. You can't undo this, and automatic keys won't be given out again.`
                : "This permanently deletes the project. You can't undo this."}
            </p>
          )}
          {impact.preview && (
            <AffectedBriefItems
              objectives={impact.preview.affectedObjectives}
              risks={impact.preview.affectedRisks}
            />
          )}
          {(action.error || impact.error) && (
            <RegistryErrorBox message={(action.error || impact.error)!} />
          )}
          <div className={styles.dialogActions}>
            {blocked && (
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  showFeatures(record.id);
                  close();
                }}
              >
                Show its features
              </button>
            )}
            <button type="button" onClick={close}>
              {blocked ? 'Close' : 'Cancel'}
            </button>
            <button
              type="submit"
              className={blocked ? styles.primary : styles.danger}
              disabled={blocked ? !destination : !!feature && !impact.preview}
            >
              {blocked
                ? `Move ${count} ${count === 1 ? 'feature' : 'features'}`
                : project
                  ? 'Delete project'
                  : 'Delete feature'}
            </button>
          </div>
        </fieldset>
      </form>
    </MutationDialog>
  );
}
