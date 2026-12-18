'use client';

import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { api } from '../organization/controls';
import {
  WorkItemActionForm,
  workItemPath,
  type ActionDialogProps,
} from './WorkItemActionForm';

export type CloseResult =
  | { requiresConfirmation: false; workItem: WorkItemDetail }
  | {
      requiresConfirmation: true;
      incompleteItems: readonly {
        id: string;
        checklistKind: string;
        label: string;
      }[];
    };

export function CloseWorkItemDialog({
  detail,
  clockQuery,
  close,
  saved,
  incompleteItems,
}: ActionDialogProps & Extract<CloseResult, { requiresConfirmation: true }>) {
  return (
    <WorkItemActionForm
      title={`${detail.closeActionLabel}?`}
      label="Close anyway"
      close={close}
      submit={async () => {
        const result = await api<CloseResult>(
          workItemPath(detail.id) + '/close' + clockQuery,
          undefined,
          'POST',
          { force: true },
        );
        if (!result.requiresConfirmation) saved(result.workItem);
      }}
    >
      <p>These checklist items are still open.</p>
      <ul>
        {incompleteItems.map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
    </WorkItemActionForm>
  );
}
