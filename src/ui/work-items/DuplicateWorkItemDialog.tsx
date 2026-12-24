'use client';

import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { api } from '../organization/controls';
import {
  WorkItemActionForm,
  workItemPath,
  type ActionDialogProps,
} from './WorkItemActionForm';
import styles from './work-items.module.css';

export function DuplicateWorkItemDialog({
  detail,
  clockQuery,
  close,
  saved,
}: ActionDialogProps) {
  const options = [
    [
      'copyDescription',
      detail.itemType === 'bug'
        ? 'Description and bug report'
        : 'Description and user story',
    ],
    ...(detail.itemType === 'story' ? [['copyAc', 'Acceptance criteria']] : []),
    ['copyChecklists', 'DoR and DoD (reset to Not done)'],
    ['copyTags', 'Tags'],
    ['copyDependencies', 'Dependencies'],
    ['linkRelated', 'Link to the original as related'],
  ];
  return (
    <WorkItemActionForm
      title="Duplicate work item"
      label="Duplicate"
      close={close}
      submit={async (form) => {
        const copyOptions = Object.fromEntries(
          options.map(([name]) => [name, form.has(name!)]),
        );
        saved(
          await api<WorkItemDetail>(
            workItemPath(detail.id) + '/duplicate' + clockQuery,
            undefined,
            'POST',
            { title: String(form.get('title')).trim(), ...copyOptions },
          ),
        );
      }}
    >
      <label>
        Title
        <input name="title" defaultValue={`Copy of ${detail.title}`} required />
      </label>
      <div className={styles.copyOptions} role="group" aria-label="Copy">
        <strong>Copy</strong>
        {options.map(([name, label]) => (
          <label key={name}>
            <input
              type="checkbox"
              name={name}
              defaultChecked={name !== 'copyDependencies'}
            />
            {label}
          </label>
        ))}
      </div>
      <p className={styles.dialogNotice}>
        The copy opens without a PI, Sprint, or Owner.
      </p>
    </WorkItemActionForm>
  );
}
