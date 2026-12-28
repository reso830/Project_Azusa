'use client';

import { useState } from 'react';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { api, ApiRequestError } from '../organization/controls';
import { AffectedBriefItems } from '../pi-brief/BriefImpact';
import { WorkItemActionForm, workItemPath } from './WorkItemActionForm';

export function DeleteWorkItemDialog({
  detail,
  clockQuery,
  close,
  deleted,
}: {
  detail: WorkItemDetail;
  clockQuery: string;
  close: () => void;
  deleted: () => void;
}) {
  const [current, setCurrent] = useState(detail);
  const risks = current.affectedRiskLinksOnDelete;
  return (
    <WorkItemActionForm
      title="Delete work item?"
      label="Delete item"
      danger
      close={close}
      disabled={!current.canDelete}
      issue={current.deleteBlockedReason ?? undefined}
      submit={async () => {
        const path = workItemPath(detail.id);
        try {
          await api(path, undefined, 'DELETE', {
            expectedMutationVersion: current.mutationVersion,
            expectedAffectedRiskIds: risks.map((r) => r.riskId),
          });
        } catch (cause) {
          if (cause instanceof ApiRequestError && cause.status === 409)
            setCurrent(await api<WorkItemDetail>(path + clockQuery));
          throw cause;
        }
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
      <AffectedBriefItems risks={risks} />
    </WorkItemActionForm>
  );
}
