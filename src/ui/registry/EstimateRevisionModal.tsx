'use client';
import { useId, type FormEvent } from 'react';
import {
  formatHighLevelEstimate,
  type EstimateRevisionView,
  type FeatureDetail,
  type FeatureSummary,
} from '@/domain/registry/read-models';
import { api, MutationDialog } from '../organization/controls';
import { FeatureKey } from './FeaturesPanel';
import { RegistryErrorBox } from './RegistryErrorBox';
import {
  EstimateFields,
  estimateInput,
  useRegistryAction,
} from './registry-form';
import styles from './registry.module.css';

export function EstimateRevisionModal({
  feature,
  revision,
  close,
  saved,
}: {
  feature: FeatureSummary;
  revision?: EstimateRevisionView;
  close: () => void;
  saved: (feature: FeatureDetail) => void;
}) {
  const action = useRegistryAction();
  const errorId = useId();
  const current = feature.currentEstimate;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = estimateInput(new FormData(event.currentTarget));
    const result = await action.run(() =>
      api<{ feature: FeatureDetail }>(
        `/api/registry/features/${feature.id}/estimates${revision ? `/${revision.id}` : ''}`,
        undefined,
        revision ? 'PATCH' : 'POST',
        data,
      ),
    );
    if (result) {
      saved(result.feature);
      close();
    }
  }
  return (
    <MutationDialog
      title={
        <span className={styles.dialogTitle}>
          <FeatureKey feature={feature} />
          {revision
            ? `Edit Revision ${revision.revisionNumber}`
            : 'Add estimate revision'}
        </span>
      }
      className={styles.dialog}
      busy={action.busy}
      close={close}
    >
      {current && (
        <p className={styles.estimateContext}>
          Current:{' '}
          <b>
            {formatHighLevelEstimate(
              current.estimateValue,
              current.estimateUnit,
            )}
          </b>{' '}
          (Revision {current.revisionNumber})
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={action.busy}>
          <EstimateFields
            revision={revision}
            errorId={action.error ? errorId : undefined}
          />
          {action.error && (
            <RegistryErrorBox id={errorId} message={action.error} />
          )}
          <div className={styles.dialogActions}>
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button type="submit" className={styles.primary}>
              {revision ? 'Save revision' : 'Add revision'}
            </button>
          </div>
        </fieldset>
      </form>
    </MutationDialog>
  );
}
