'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { FeatureColorToken } from '@/domain/registry/feature-palette';
import {
  formatHighLevelEstimate,
  type FeatureDetail,
  type RegistryView,
} from '@/domain/registry/read-models';
import { api, MutationDialog } from '../organization/controls';
import { FeatureFields, featureInput } from './FeatureModal';
import {
  EstimateFields,
  estimateInput,
  useRegistryAction,
} from './registry-form';
import styles from './registry.module.css';

export function FeatureDetailModal({
  id,
  artName,
  view,
  close,
  onSaved,
}: {
  id: string;
  artName: string;
  view: RegistryView;
  close: () => void;
  onSaved: () => void;
}) {
  const [result, setResult] = useState<{
    feature?: FeatureDetail;
    error?: string;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [change, setChange] = useState<'metadata' | 'estimate'>();
  const [status, setStatus] = useState('');
  const [colour, setColour] = useState<FeatureColorToken>();
  const action = useRegistryAction();
  const path = `/api/registry/features/${id}`;
  const feature = result?.feature;

  useEffect(() => {
    const controller = new AbortController();
    void api<{ feature: FeatureDetail }>(path, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setResult(value);
      },
      (error: Error) => {
        if (!controller.signal.aborted) setResult({ error: error.message });
      },
    );
    return () => controller.abort();
  }, [path, attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!feature) return;
    const fields = featureInput(
      new FormData(event.currentTarget),
      colour ?? feature.colorToken,
    );
    setChange('metadata');
    setStatus('');
    const saved = await action.run(() =>
      api<{ feature: FeatureDetail }>(path, undefined, 'PATCH', fields),
    );
    if (saved) {
      setResult(saved);
      setStatus('Feature saved.');
      onSaved();
    }
  }

  async function append(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = estimateInput(new FormData(form));
    setChange('estimate');
    setStatus('');
    const saved = await action.run(() =>
      api<{ feature: FeatureDetail }>(
        `${path}/estimates`,
        undefined,
        'POST',
        fields,
      ),
    );
    if (saved) {
      setResult(saved);
      setStatus('Estimate revision added.');
      form.reset();
      onSaved();
    }
  }

  return (
    <MutationDialog
      title="Feature details"
      subtitle={`ART · ${artName}`}
      className={`${styles.dialog} ${styles.detailDialog}`}
      busy={action.busy}
      close={close}
    >
      {!result && <p role="status">Loading Feature…</p>}
      {result?.error && (
        <div className={styles.empty}>
          <p role="alert">{result.error}</p>
          <button
            type="button"
            onClick={() => {
              setResult(undefined);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
      {feature && (
        <>
          <form
            aria-label="Edit Feature"
            className={styles.detailForm}
            onSubmit={save}
          >
            <fieldset disabled={action.busy}>
              <FeatureFields
                view={view}
                feature={feature}
                colour={colour ?? feature.colorToken}
                onColour={setColour}
              />
              {change === 'metadata' && action.error && (
                <p className={styles.error} role="alert">
                  {action.error}
                </p>
              )}
              <div className={styles.dialogActions}>
                <button className={styles.primary} type="submit">
                  Save Feature
                </button>
              </div>
            </fieldset>
          </form>
          <dl className={styles.featureFacts}>
            <div>
              <dt>Created</dt>
              <dd>
                <AuditTime timestamp={feature.createdAt} /> ·{' '}
                {feature.createdBy}
              </dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>
                <AuditTime timestamp={feature.updatedAt} /> ·{' '}
                {feature.updatedBy}
              </dd>
            </div>
          </dl>
          <section className={styles.history} aria-label="Estimate History">
            <h4>Estimate History</h4>
            <p>
              Current High-Level Estimate:{' '}
              <strong>
                {feature.currentEstimate
                  ? formatHighLevelEstimate(
                      feature.currentEstimate.estimateValue,
                      feature.currentEstimate.estimateUnit,
                    )
                  : 'No estimate'}
              </strong>
            </p>
            {feature.estimateHistory.length > 0 && (
              <ol>
                {feature.estimateHistory.map((revision) => (
                  <li key={revision.id}>
                    <strong>Revision {revision.revisionNumber}</strong>{' '}
                    <span className={styles.featureKey}>
                      {formatHighLevelEstimate(
                        revision.estimateValue,
                        revision.estimateUnit,
                      )}
                    </span>
                    <p>
                      <AuditTime timestamp={revision.createdAt} /> ·{' '}
                      {revision.createdBy}
                    </p>
                    {revision.note && <p>{revision.note}</p>}
                  </li>
                ))}
              </ol>
            )}
            <form
              aria-label="Add Estimate Revision"
              className={styles.detailForm}
              onSubmit={append}
            >
              <fieldset disabled={action.busy}>
                <EstimateFields />
                {change === 'estimate' && action.error && (
                  <p className={styles.error} role="alert">
                    {action.error}
                  </p>
                )}
                <div className={styles.dialogActions}>
                  <button className={styles.primary} type="submit">
                    Add Estimate Revision
                  </button>
                </div>
              </fieldset>
            </form>
          </section>
        </>
      )}
      {status && <p role="status">{status}</p>}
      <div className={styles.dialogActions}>
        <button type="button" onClick={close} disabled={action.busy}>
          Close
        </button>
      </div>
    </MutationDialog>
  );
}

function AuditTime({ timestamp }: { timestamp: string }) {
  return (
    <time dateTime={timestamp}>{new Date(timestamp).toLocaleString()}</time>
  );
}
