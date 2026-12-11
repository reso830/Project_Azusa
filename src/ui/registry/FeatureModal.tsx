'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  DEFAULT_FEATURE_COLOR_TOKEN,
  FEATURE_PASTEL_PALETTE,
  type FeatureColorToken,
} from '@/domain/registry/feature-palette';
import type {
  FeatureDetail,
  RegistryView,
} from '@/domain/registry/read-models';
import { api, Editor, MutationDialog } from '../organization/controls';
import {
  EstimateFields,
  estimateInput,
  field,
  RegistryPalette,
  useRegistryAction,
} from './registry-form';
import styles from './registry.module.css';

const colours = FEATURE_PASTEL_PALETTE.map((entry) => ({
  ...entry,
  value: entry.token,
  label: entry.token,
}));

export function featureInput(form: FormData, colorToken: FeatureColorToken) {
  return {
    projectId: field(form, 'projectId'),
    owningTeamId: field(form, 'owningTeamId'),
    piId: field(form, 'piId'),
    name: field(form, 'name'),
    featureKey: field(form, 'featureKey'),
    description: field(form, 'description') || null,
    targetDate: field(form, 'targetDate') || null,
    colorToken,
  };
}

export function FeatureFields({
  view,
  project,
  feature,
  colour,
  onColour,
}: {
  view: RegistryView;
  project?: string;
  feature?: FeatureDetail;
  colour: FeatureColorToken;
  onColour: (colour: FeatureColorToken) => void;
}) {
  return (
    <div className={styles.featureFields}>
      <label className={styles.fullField}>
        Project
        <select
          name="projectId"
          aria-label="Project"
          required
          defaultValue={feature?.projectId ?? project ?? ''}
        >
          <option value="" disabled>
            Select a Project
          </option>
          {view.projects.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Owning Team
        <select
          name="owningTeamId"
          aria-label="Owning Team"
          required
          defaultValue={feature?.owningTeamId ?? ''}
        >
          <option value="" disabled>
            Select a Team
          </option>
          {view.teams
            .filter(
              (item) =>
                item.recordStatus === 'active' ||
                item.id === feature?.owningTeamId,
            )
            .map(({ id, name, recordStatus }) => (
              <option key={id} value={id}>
                {name}
                {recordStatus === 'archived' ? ' (Archived)' : ''}
              </option>
            ))}
        </select>
      </label>
      <label>
        PI
        <select
          name="piId"
          aria-label="PI"
          required
          defaultValue={feature?.piId ?? ''}
        >
          <option value="" disabled>
            Select a PI
          </option>
          {view.pis
            .filter(
              (item) =>
                item.recordStatus === 'active' || item.id === feature?.piId,
            )
            .map(({ id, name, recordStatus }) => (
              <option key={id} value={id}>
                {name}
                {recordStatus === 'archived' ? ' (Archived)' : ''}
              </option>
            ))}
        </select>
      </label>
      <label className={styles.fullField}>
        Title
        <input
          name="name"
          required
          maxLength={160}
          defaultValue={feature?.name}
        />
      </label>
      <label>
        Feature key{!feature && ' (optional)'}
        <input
          name="featureKey"
          required={!!feature}
          maxLength={32}
          defaultValue={feature?.featureKey}
        />
        {!feature && (
          <small>
            Leave blank to assign the next automatic key, such as F-1.
          </small>
        )}
      </label>
      <label>
        Target date (optional)
        <input
          type="date"
          name="targetDate"
          defaultValue={feature?.targetDate ?? ''}
        />
      </label>
      <label className={styles.fullField}>
        Description (optional)
        <textarea
          name="description"
          rows={2}
          maxLength={4000}
          defaultValue={feature?.description ?? ''}
        />
      </label>
      <div className={styles.fullField}>
        <RegistryPalette
          label="Feature colour"
          colours={colours}
          value={colour}
          onChange={onColour}
        />
      </div>
    </div>
  );
}

export function FeatureModal({
  artName,
  view,
  project,
  close,
  onSaved,
}: {
  artName: string;
  view: RegistryView;
  project: string;
  close: () => void;
  onSaved: () => void;
}) {
  const [colour, setColour] = useState<FeatureColorToken>(
    DEFAULT_FEATURE_COLOR_TOKEN,
  );
  const [includeEstimate, setIncludeEstimate] = useState(false);
  const action = useRegistryAction();
  const hasTeam = view.teams.some((item) => item.recordStatus === 'active');
  const hasPi = view.pis.some((item) => item.recordStatus === 'active');

  if (!hasTeam || !hasPi) {
    return (
      <MutationDialog
        title="Create Feature"
        subtitle={`ART · ${artName}`}
        className={styles.dialog}
        busy={false}
        close={close}
      >
        <p>A Feature needs an active Team and PI in this ART.</p>
        <ul>
          {!hasTeam && (
            <li>
              <Link href="/settings/organization/arts-and-teams">
                Configure Teams in Settings
              </Link>
            </li>
          )}
          {!hasPi && (
            <li>
              <Link href="/settings/organization/iterations">
                Configure PIs in Settings
              </Link>
            </li>
          )}
        </ul>
        <div className={styles.dialogActions}>
          <button type="button" onClick={close}>
            Cancel
          </button>
        </div>
      </MutationDialog>
    );
  }

  async function submit(form: FormData) {
    return Boolean(
      await action.run(async () => {
        await api('/api/registry/features', undefined, 'POST', {
          ...featureInput(form, colour),
          initialEstimate: includeEstimate ? estimateInput(form) : null,
        });
        onSaved();
        return true;
      }),
    );
  }
  return (
    <Editor
      title="Create Feature"
      subtitle={`ART · ${artName}`}
      dialogClassName={`${styles.dialog} ${styles.detailDialog}`}
      submitLabel="Create Feature"
      busy={action.busy}
      error={action.error}
      close={close}
      submit={submit}
    >
      <div className={styles.formFields}>
        <FeatureFields
          view={view}
          project={project}
          colour={colour}
          onColour={setColour}
        />
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={includeEstimate}
            onChange={(event) => setIncludeEstimate(event.target.checked)}
          />
          Initial High-Level Estimate
        </label>
        {includeEstimate && <EstimateFields />}
      </div>
    </Editor>
  );
}
