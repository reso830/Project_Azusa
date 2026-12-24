'use client';

import { api } from '../organization/controls';
import { WorkItemActionForm } from '../work-items/WorkItemActionForm';
import s from './dependencies.module.css';

const text = (form: FormData, name: string) =>
  String(form.get(name) ?? '').trim() || null;

export function EditInternalDependencyPopover({
  dependencyId,
  displayName,
  name,
  note,
  close,
  saved,
}: {
  dependencyId: string;
  displayName: string;
  name: string | null;
  note: string | null;
  close: () => void;
  saved: () => void;
}) {
  return (
    <WorkItemActionForm
      title="Edit dependency"
      label="Save"
      close={close}
      submit={async (form) => {
        await api(`/api/dependencies/${dependencyId}`, undefined, 'PATCH', {
          name: text(form, 'name'),
          note: text(form, 'note'),
        });
        saved();
      }}
    >
      <div className={s.popover}>
        <label className={s.field}>
          Name
          <input
            name="name"
            maxLength={160}
            placeholder={displayName}
            defaultValue={name ?? ''}
          />
        </label>
        <label className={s.field}>
          Note
          <textarea name="note" maxLength={2000} defaultValue={note ?? ''} />
        </label>
      </div>
    </WorkItemActionForm>
  );
}
