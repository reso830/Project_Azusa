'use client';

import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { api } from '../organization/controls';
import { WorkItemActionForm, workItemPath } from './WorkItemActionForm';

export function DeleteWorkItemDialog({
  detail,
  close,
  deleted,
}: {
  detail: WorkItemDetail;
  close: () => void;
  deleted: () => void;
}) {
  return (
    <WorkItemActionForm
      title="Delete work item?"
      label="Delete item"
      danger
      close={close}
      disabled={!detail.canDelete}
      issue={detail.deleteBlockedReason ?? undefined}
      submit={async () => {
        await api(workItemPath(detail.id), undefined, 'DELETE');
        deleted();
      }}
    >
      <p>
        Deleting permanently erases the item and its history. Use this for items
        created by mistake.
      </p>
      <p>
        Use <strong>Remove</strong> for out-of-scope work so the record and
        reason stay available.
      </p>
    </WorkItemActionForm>
  );
}
