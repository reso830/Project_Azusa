'use client';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { useState } from 'react';
import {
  DEFAULT_FEATURE_COLOR_TOKEN,
  FEATURE_PASTEL_PALETTE,
  type FeatureColorToken,
} from '@/domain/registry/feature-palette';
import type { RegistryView } from '@/domain/registry/read-models';
import { api, Editor } from '../organization/controls';
import {
  EstimateFields,
  estimateInput,
  field,
  RegistryPalette,
  useRegistryAction,
} from './registry-form';
import { RegistryErrorBox } from './RegistryErrorBox';
import styles from './registry.module.css';

export const featureColours = FEATURE_PASTEL_PALETTE.map(
  ({ token, bg, swatch }) => ({
    bg,
    border: swatch,
    value: token,
    label: token[0]!.toUpperCase() + token.slice(1),
  }),
);

export function FeatureModal({
  view,
  project,
  close,
  onSaved,
}: {
  view: RegistryView;
  project: string;
  close: () => void;
  onSaved: (message: string, key: string) => void;
}) {
  const [colour, setColour] = useState<FeatureColorToken>(
    DEFAULT_FEATURE_COLOR_TOKEN,
  );
  const [estimate, setEstimate] = useState(false);
  const action = useRegistryAction();
  async function submit(form: FormData) {
    return Boolean(
      await action.run(async () => {
        const { feature } = await api<{
          feature: { featureKey: string; name: string };
        }>('/api/registry/features', undefined, 'POST', {
          name: field(form, 'name'),
          projectId: field(form, 'projectId'),
          owningTeamId: field(form, 'owningTeamId'),
          piId: field(form, 'piId'),
          featureKey: field(form, 'featureKey'),
          targetDate: field(form, 'targetDate') || null,
          colorToken: colour,
          description: field(form, 'description') || null,
          initialEstimate: estimate ? estimateInput(form) : undefined,
        });
        onSaved(`${feature.name} created`, feature.featureKey);
        return true;
      }),
    );
  }
  return (
    <Editor
      title="New feature"
      dialogClassName={`${styles.dialog} ${styles.createFeature}`}
      submitLabel="Create feature"
      busy={action.busy}
      close={close}
      submit={submit}
    >
      <div className={styles.featureForm}>
        <label className={styles.fullField}>
          Name
          <input name="name" required maxLength={160} />
        </label>
        <label className={styles.fullField}>
          Project
          <select
            aria-label="Project"
            name="projectId"
            required
            defaultValue={
              project ||
              (view.projects.length === 1 ? view.projects[0]?.id : '')
            }
          >
            <option value="" disabled>
              Select a project
            </option>
            {view.projects.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Team
          <select
            aria-label="Team"
            name="owningTeamId"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Select a team
            </option>
            {view.teams
              .filter((item) => item.recordStatus === 'active')
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label>
          PI
          <select aria-label="PI" name="piId" required defaultValue="">
            <option value="" disabled>
              Select a PI
            </option>
            {view.pis
              .filter((item) => item.recordStatus === 'active')
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <div className={styles.fieldLabel}>
          <span id="new-feature-key-label">
            <GlossaryTerm
              termId="feature-key"
              contextNote="Leave it blank for the next key in this ART, or type your own. A key is never given out twice."
            >
              Key
            </GlossaryTerm>
          </span>
          <input
            aria-labelledby="new-feature-key-label"
            name="featureKey"
            maxLength={32}
            placeholder={
              view.nextFeatureKey ? `Next: ${view.nextFeatureKey}` : undefined
            }
          />
        </div>
        <label>
          Target date
          <input type="date" name="targetDate" />
        </label>
        <div className={styles.fullField}>
          <RegistryPalette
            label="Feature colour"
            caption={`Colour · ${featureColours.find((item) => item.value === colour)?.label}`}
            colours={featureColours}
            value={colour}
            onChange={setColour}
          />
        </div>
        <label className={styles.fullField}>
          Description
          <textarea name="description" rows={3} maxLength={4000} />
        </label>
        <div className={styles.fullField}>
          <button
            type="button"
            className={styles.linkButton}
            aria-expanded={estimate}
            onClick={() => setEstimate(!estimate)}
          >
            {estimate
              ? '− Remove High-Level Estimate'
              : '+ Add a High-Level Estimate'}
          </button>
          {estimate && <EstimateFields />}
        </div>
        {action.error && (
          <div className={styles.fullField}>
            <RegistryErrorBox message={action.error} />
          </div>
        )}
      </div>
    </Editor>
  );
}
