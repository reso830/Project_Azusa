'use client';

import { useState } from 'react';
import {
  BUG_REMOVED_REASONS,
  STORY_REMOVED_REASONS,
} from '@/domain/work-items/constants';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { api } from '../organization/controls';
import { WorkItemSelect } from '../registry/WorkItemPickers';
import {
  WorkItemActionForm,
  workItemPath,
  type ActionDialogProps,
} from './WorkItemActionForm';

export function RemoveWorkItemDialog({
  detail,
  clockQuery,
  saved,
  close,
}: ActionDialogProps) {
  const [reason, setReason] = useState('');
  const reasons =
    detail.itemType === 'bug' ? BUG_REMOVED_REASONS : STORY_REMOVED_REASONS;
  return (
    <WorkItemActionForm
      title="Remove work item?"
      label="Remove"
      close={close}
      disabled={!reason}
      submit={async (form) =>
        saved(
          await api<WorkItemDetail>(
            workItemPath(detail.id) + '/remove' + clockQuery,
            undefined,
            'POST',
            {
              reason,
              note: String(form.get('note') ?? '').trim() || null,
            },
          ),
        )
      }
    >
      <p>
        The work item and its history stay available. Removed work is excluded
        from completed work.
      </p>
      <WorkItemSelect
        label="Reason"
        variant="field"
        value={reason}
        onChange={setReason}
        disabled={false}
        options={reasons.map((name) => ({ id: name, name }))}
      />
      <label>
        Note (optional)
        <textarea name="note" rows={3} />
      </label>
    </WorkItemActionForm>
  );
}
