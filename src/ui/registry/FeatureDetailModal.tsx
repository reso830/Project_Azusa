'use client';
import { useEffect, useId, useState, type ReactNode } from 'react';
import {
  getFeaturePastel,
  type FeatureColorToken,
} from '@/domain/registry/feature-palette';
import {
  formatHighLevelEstimate,
  type EstimateRevisionView,
  type FeatureDetail,
  type RegistryView,
} from '@/domain/registry/read-models';
import { api, MutationDialog } from '../organization/controls';
import { KumikoIcon } from '../icons/KumikoIcon';
import { EstimateRevisionModal } from './EstimateRevisionModal';
import { featureColours } from './FeatureModal';
import { RegistryErrorBox } from './RegistryErrorBox';
import { RegistryMenu } from './RegistryMenu';
import { RegistryPalette, useRegistryAction } from './registry-form';
import {
  WorkItemDetails,
  WorkItemHeading,
  WorkItemMeta,
} from './WorkItemModalLayout';
import styles from './registry.module.css';

type Field =
  | 'name'
  | 'featureKey'
  | 'projectId'
  | 'owningTeamId'
  | 'piId'
  | 'description'
  | 'targetDate'
  | 'colorToken';

function AuditTime({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {new Date(value).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}
    </time>
  );
}

export function FeatureDetailModal({
  id,
  artName,
  view,
  close,
  onSaved,
  onDelete,
  feedback,
}: {
  id: string;
  artName: string;
  view: RegistryView;
  close: () => void;
  onSaved: (message: string, key: string) => void;
  onDelete: (feature: FeatureDetail) => void;
  feedback: ReactNode;
}) {
  const [feature, setFeature] = useState<FeatureDetail>();
  const [readError, setReadError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<Field>();
  const [description, setDescription] = useState(false);
  const [estimate, setEstimate] = useState<EstimateRevisionView | null>();
  const [keyDraft, setKeyDraft] = useState<string>();
  const action = useRegistryAction();
  const errorId = useId();
  const path = `/api/registry/features/${id}`;
  useEffect(() => {
    const controller = new AbortController();
    void api<{ feature: FeatureDetail }>(path, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setFeature(result.feature);
      },
      (error: Error) => {
        if (!controller.signal.aborted) setReadError(error.message);
      },
    );
    return () => controller.abort();
  }, [path, attempt]);

  async function save(field: Field, value: string | null) {
    if (!feature || action.busy || value === feature[field]) return;
    setSaving(field);
    const result = await action.run(() =>
      api<{ feature: FeatureDetail }>(path, undefined, 'PATCH', {
        [field]: value,
      }),
    );
    if (result) {
      setFeature(result.feature);
      setKeyDraft(undefined);
      if (field === 'description') setDescription(false);
      onSaved(`${result.feature.name} saved`, result.feature.featureKey);
    }
  }

  const selectedEstimate = feature?.currentEstimate;
  const colourLabel = featureColours.find(
    (colour) => colour.value === feature?.colorToken,
  )?.label;
  const inlineKeyError = saving === 'featureKey' ? action.error : undefined;
  const activeOptions = (options: typeof view.teams, selected: string) =>
    options.filter(
      (option) => option.recordStatus === 'active' || option.id === selected,
    );
  return (
    <>
      <MutationDialog
        title={<span className={styles.visuallyHidden}>Feature details</span>}
        className={`${styles.dialog} ${styles.detailDialog}`}
        busy={action.busy}
        close={close}
      >
        {!feature && !readError && <p role="status">Loading Feature…</p>}
        {readError && (
          <>
            <RegistryErrorBox message={readError} />
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => {
                setReadError(undefined);
                setAttempt(attempt + 1);
              }}
            >
              Retry
            </button>
          </>
        )}
        {!feature && (
          <button type="button" onClick={close}>
            Close
          </button>
        )}
        {feature && (
          <>
            <WorkItemHeading
              stripe={getFeaturePastel(feature.colorToken).swatch}
              identity={
                <span className={styles.mono}>{feature.featureKey}</span>
              }
              title={
                <input
                  key={feature.name}
                  aria-label="Feature title"
                  defaultValue={feature.name}
                  maxLength={160}
                  disabled={action.busy}
                  onBlur={(event) => {
                    const text = event.target.value.trim();
                    if (text) void save('name', text);
                    else event.target.value = feature.name;
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              }
              actions={
                <>
                  <RegistryMenu label={`Actions for ${feature.featureKey}`}>
                    {(dismiss) => (
                      <button
                        type="button"
                        className={styles.deleteAction}
                        onClick={() => {
                          dismiss();
                          onDelete(feature);
                        }}
                      >
                        Delete feature
                      </button>
                    )}
                  </RegistryMenu>
                  <button type="button" aria-label="Close" onClick={close}>
                    <KumikoIcon name="close" size={18} />
                  </button>
                </>
              }
            />
            <WorkItemMeta>
              <label>
                Project
                <span className={styles.metaProject}>
                  <i
                    aria-hidden="true"
                    style={{ backgroundColor: feature.projectColor }}
                  />
                  <select
                    aria-label="Project"
                    value={feature.projectId}
                    disabled={action.busy}
                    onChange={(event) =>
                      void save('projectId', event.target.value)
                    }
                  >
                    {view.projects.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
              <label>
                Team
                <select
                  aria-label="Team"
                  value={feature.owningTeamId}
                  disabled={action.busy}
                  onChange={(event) =>
                    void save('owningTeamId', event.target.value)
                  }
                >
                  {activeOptions(view.teams, feature.owningTeamId).map(
                    ({ id, name, recordStatus }) => (
                      <option key={id} value={id}>
                        {name}
                        {recordStatus === 'archived' && ' (Archived)'}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                PI
                <select
                  aria-label="PI"
                  value={feature.piId}
                  disabled={action.busy}
                  onChange={(event) => void save('piId', event.target.value)}
                >
                  {activeOptions(view.pis, feature.piId).map(
                    ({ id, name, recordStatus }) => (
                      <option key={id} value={id}>
                        {name}
                        {recordStatus === 'archived' && ' (Archived)'}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Target date
                <input
                  type="date"
                  aria-label="Target date"
                  value={feature.targetDate ?? ''}
                  disabled={action.busy}
                  onChange={(event) =>
                    void save('targetDate', event.target.value || null)
                  }
                />
              </label>
              <div>
                <abbr title="The Current High-Level Estimate, from the latest revision below. Days and weeks are never converted to story points.">
                  High-Level Estimate
                </abbr>
                <b className={styles.mono}>
                  {selectedEstimate ? (
                    formatHighLevelEstimate(
                      selectedEstimate.estimateValue,
                      selectedEstimate.estimateUnit,
                    )
                  ) : (
                    <span title="No estimate" aria-label="No estimate">
                      —
                    </span>
                  )}
                </b>
              </div>
            </WorkItemMeta>
            {action.error && !inlineKeyError && (
              <RegistryErrorBox message={action.error} />
            )}
            <div className={styles.workBody}>
              <div>
                <section aria-label="Description">
                  <div className={styles.workSectionHeading}>
                    <h4>Description</h4>
                    {!description && (
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={() => setDescription(true)}
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  {description ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        const value =
                          String(
                            new FormData(event.currentTarget).get(
                              'description',
                            ) ?? '',
                          ).trim() || null;
                        if (value === feature.description)
                          setDescription(false);
                        else void save('description', value);
                      }}
                    >
                      <textarea
                        aria-label="Description"
                        name="description"
                        defaultValue={feature.description ?? ''}
                        rows={4}
                        maxLength={4000}
                      />
                      <div className={styles.dialogActions}>
                        <button
                          type="button"
                          onClick={() => setDescription(false)}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className={styles.primary}
                          disabled={action.busy}
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  ) : (
                    <p className={styles.workDescription}>
                      {feature.description || (
                        <span
                          title="No description"
                          aria-label="No description"
                        >
                          —
                        </span>
                      )}
                    </p>
                  )}
                </section>
                <section aria-label="Estimate History">
                  <div className={styles.workSectionHeading}>
                    <h4>
                      <abbr title="Every estimate this feature has had. Only the latest can be edited, and only until another is added.">
                        Estimate History
                      </abbr>
                    </h4>
                    <button
                      type="button"
                      className={styles.linkButton}
                      onClick={() => setEstimate(null)}
                    >
                      + Add revision
                    </button>
                  </div>
                  <ol className={styles.history}>
                    {[...feature.estimateHistory].reverse().map((revision) => (
                      <li key={revision.id}>
                        <div>
                          <strong>Revision {revision.revisionNumber}</strong>
                          {revision.id === selectedEstimate?.id && (
                            <>
                              <span className={styles.currentChip}>
                                Current
                              </span>
                              <button
                                type="button"
                                aria-label={`Edit Revision ${revision.revisionNumber}`}
                                title={`Edit Revision ${revision.revisionNumber}. You can edit the latest revision until another is added.`}
                                onClick={() => setEstimate(revision)}
                              >
                                <KumikoIcon name="edit" size={15} />
                              </button>
                            </>
                          )}
                          <b className={styles.mono}>
                            {formatHighLevelEstimate(
                              revision.estimateValue,
                              revision.estimateUnit,
                            )}
                          </b>
                        </div>
                        {revision.note && <p>{revision.note}</p>}
                        <small>
                          <AuditTime value={revision.createdAt} /> ·{' '}
                          {revision.createdBy}
                          {revision.editedAt && (
                            <>
                              {' '}
                              · edited <AuditTime value={revision.editedAt} />
                            </>
                          )}
                        </small>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
              <WorkItemDetails>
                <div>
                  <dt>
                    <label htmlFor={`${errorId}-key`}>
                      <abbr title="Change the key if you need to. Links keep working, and the old automatic key is not handed out again.">
                        Key
                      </abbr>
                    </label>
                  </dt>
                  <dd>
                    <input
                      id={`${errorId}-key`}
                      className={styles.keyInput}
                      maxLength={32}
                      value={keyDraft ?? feature.featureKey}
                      disabled={action.busy}
                      aria-invalid={inlineKeyError ? true : undefined}
                      aria-describedby={inlineKeyError ? errorId : undefined}
                      onChange={(event) => setKeyDraft(event.target.value)}
                      onBlur={(event) => {
                        const value = event.target.value.trim();
                        if (value) void save('featureKey', value);
                        else setKeyDraft(undefined);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                      }}
                    />
                    {inlineKeyError && (
                      <RegistryErrorBox id={errorId} message={inlineKeyError} />
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Colour</dt>
                  <dd>
                    <RegistryMenu
                      label={`Feature colour: ${colourLabel}`}
                      className={styles.colourMenu}
                      trigger={
                        <>
                          {colourLabel}
                          <KumikoIcon name="chevron" size={13} />
                        </>
                      }
                    >
                      {(dismiss) => (
                        <RegistryPalette
                          label="Feature colour"
                          colours={featureColours}
                          value={feature.colorToken}
                          onChange={(colour: FeatureColorToken) => {
                            dismiss();
                            void save('colorToken', colour);
                          }}
                        />
                      )}
                    </RegistryMenu>
                  </dd>
                </div>
                <div>
                  <dt>ART</dt>
                  <dd>{artName}</dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>
                    <AuditTime value={feature.createdAt} /> ·{' '}
                    {feature.createdBy}
                  </dd>
                </div>
                <div>
                  <dt>Updated</dt>
                  <dd>
                    <AuditTime value={feature.updatedAt} /> ·{' '}
                    {feature.updatedBy}
                  </dd>
                </div>
              </WorkItemDetails>
            </div>
          </>
        )}
        {feedback}
      </MutationDialog>
      {feature && estimate !== undefined && (
        <EstimateRevisionModal
          feature={feature}
          revision={estimate ?? undefined}
          close={() => setEstimate(undefined)}
          saved={(updated) => {
            setFeature(updated);
            onSaved(
              estimate ? 'Estimate revision saved' : 'Estimate revision added',
              updated.featureKey,
            );
          }}
        />
      )}
    </>
  );
}
