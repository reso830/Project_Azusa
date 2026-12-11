'use client';

import { useState } from 'react';
import { PROJECT_COLOR_PRESETS } from '@/domain/registry/feature-palette';
import type { ProjectSummary } from '@/domain/registry/read-models';
import { api, Editor } from '../organization/controls';
import { field, RegistryPalette, useRegistryAction } from './registry-form';
import styles from './registry.module.css';

const presetNames: Record<(typeof PROJECT_COLOR_PRESETS)[number], string> = {
  '#2F62C8': 'Blue',
  '#2E8B57': 'Sea green',
  '#C93A3A': 'Red',
  '#E8890C': 'Orange',
  '#7A4CC2': 'Purple',
  '#11806F': 'Teal',
  '#B8407E': 'Magenta',
  '#3F4148': 'Charcoal',
  '#A39C93': 'Warm grey',
  '#00B0F0': 'Sky blue',
};

const colours = PROJECT_COLOR_PRESETS.map((hex) => ({
  value: hex,
  label: presetNames[hex],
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
  onSaved: () => void;
}) {
  const [colour, setColour] = useState<string>(
    project?.color ?? PROJECT_COLOR_PRESETS[0],
  );
  const action = useRegistryAction();
  async function submit(form: FormData) {
    return Boolean(
      await action.run(async () => {
        const fields = {
          name: field(form, 'name'),
          description: field(form, 'description'),
          color: colour,
        };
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
        onSaved();
        return true;
      }),
    );
  }
  return (
    <Editor
      title={project ? 'Edit Project' : 'Create Project'}
      subtitle={`ART · ${art.name}`}
      dialogClassName={styles.dialog}
      submitLabel={project ? 'Save Project' : 'Create Project'}
      busy={action.busy}
      error={action.error}
      close={close}
      submit={submit}
    >
      <div className={styles.formFields}>
        <label>
          Name
          <input
            name="name"
            defaultValue={project?.name}
            required
            maxLength={120}
          />
        </label>
        <label>
          Description (optional)
          <textarea
            name="description"
            defaultValue={project?.description ?? ''}
            rows={3}
            maxLength={2000}
          />
        </label>
        <RegistryPalette
          label="Project colour presets"
          colours={colours}
          value={colour}
          onChange={setColour}
        />
        <label className={styles.customColour}>
          Custom colour
          <input
            aria-label="Custom colour"
            type="color"
            value={colour.toLowerCase()}
            onChange={(event) => setColour(event.target.value.toUpperCase())}
          />
          <output>{colour}</output>
        </label>
      </div>
    </Editor>
  );
}
