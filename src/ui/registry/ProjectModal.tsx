'use client';
import { useId, useRef, useState } from 'react';
import {
  PROJECT_COLOR_PRESETS,
  projectColorLabel,
} from '@/domain/registry/feature-palette';
import type { ProjectSummary } from '@/domain/registry/read-models';
import { api, Editor } from '../organization/controls';
import { field, RegistryPalette, useRegistryAction } from './registry-form';
import { RegistryErrorBox } from './RegistryErrorBox';
import styles from './registry.module.css';

const colours = PROJECT_COLOR_PRESETS.map((hex) => ({
  value: hex,
  label: projectColorLabel(hex),
  bg: hex,
  border: hex,
  swatch: hex,
}));

export function ProjectModal({
  art,
  project,
  close,
  onSaved,
}: {
  art: { id: string; name: string };
  project?: ProjectSummary;
  close: () => void;
  onSaved: (message: string) => void;
}) {
  const [colour, setColour] = useState<string>(
    project?.color ?? PROJECT_COLOR_PRESETS[0]!,
  );
  const custom = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const action = useRegistryAction();
  async function submit(form: FormData) {
    return Boolean(
      await action.run(async () => {
        const fields = {
          name: field(form, 'name').trim(),
          description: field(form, 'description'),
          color: colour,
        };
        try {
          if (project)
            await api(
              `/api/registry/projects/${project.id}`,
              undefined,
              'PATCH',
              fields,
            );
          else
            await api('/api/registry/projects', undefined, 'POST', {
              ...fields,
              trainId: art.id,
            });
        } catch (error) {
          if (
            error instanceof Error &&
            error.message.includes('name already exists')
          )
            throw new Error(
              `${art.name} already has a project called ${fields.name}. Pick another name.`,
            );
          throw error;
        }
        onSaved(`${fields.name} ${project ? 'saved' : 'created'}`);
        return true;
      }),
    );
  }
  return (
    <Editor
      title={project ? 'Edit project' : 'New project'}
      dialogClassName={styles.dialog}
      submitLabel={project ? 'Save changes' : 'Create project'}
      busy={action.busy}
      close={close}
      submit={submit}
    >
      <div className={styles.formFields}>
        <label>
          Name
          <input
            name="name"
            placeholder="e.g. Saved Payments"
            defaultValue={project?.name}
            required
            maxLength={120}
            aria-invalid={action.error ? true : undefined}
            aria-describedby={action.error ? errorId : undefined}
          />
        </label>
        {action.error && (
          <RegistryErrorBox id={errorId} message={action.error} />
        )}
        <label>
          Description (optional)
          <textarea
            name="description"
            rows={3}
            placeholder="Optional. What the project is for"
            maxLength={2000}
            defaultValue={project?.description ?? ''}
          />
        </label>
        <RegistryPalette
          label="Project colour"
          caption={`Colour · ${projectColorLabel(colour)}`}
          colours={colours}
          value={colour}
          onChange={setColour}
        />
        <div className={styles.customColour}>
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => custom.current?.click()}
          >
            Custom colour…
          </button>
          <input
            ref={custom}
            aria-label="Custom colour"
            className={styles.visuallyHidden}
            tabIndex={-1}
            type="color"
            value={colour.toLowerCase()}
            onChange={(event) => setColour(event.target.value.toUpperCase())}
          />
        </div>
      </div>
    </Editor>
  );
}
