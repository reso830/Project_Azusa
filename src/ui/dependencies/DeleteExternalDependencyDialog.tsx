'use client';

import { useRef, useState } from 'react';
import { api, MutationDialog } from '../organization/controls';
import w from '../work-items/work-items.module.css';
import type { ExternalRecord } from './AddDependencyDialog';

export function DeleteExternalDependencyDialog({
  record,
  close,
  deleted,
  refresh,
}: {
  record: ExternalRecord;
  close: () => void;
  deleted: () => void;
  refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);
  async function confirm() {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await api(
        `/api/external-dependencies/${record.id}`,
        undefined,
        'DELETE',
        {
          expectedMutationVersion: record.mutationVersion,
          expectedLinkedWorkItemIds: record.linkedWorkItems.map((i) => i.id),
          confirmed: true,
        },
      );
      deleted();
    } catch (cause) {
      // A 409 means the links changed since the list was shown: show the current list.
      setError(cause instanceof Error ? cause.message : 'Delete failed.');
      await refresh().catch(() => {});
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  return (
    <MutationDialog
      title="Delete external dependency?"
      busy={busy}
      close={() => !writing.current && close()}
      className={w.actionDialog}
    >
      <fieldset disabled={busy}>
        <p>
          This permanently deletes <b>{record.title}</b> and removes it from
          every linked work item:
        </p>
        {record.linkedWorkItems.length ? (
          <ul aria-label="Affected work items">
            {record.linkedWorkItems.map((i) => (
              <li key={i.id}>
                {i.workItemKey} · {i.title}
              </li>
            ))}
          </ul>
        ) : (
          <p className={w.muted}>No linked work items.</p>
        )}
        {error && (
          <p role="alert" className={w.error}>
            {error}
          </p>
        )}
        <footer className={w.dialogFooter}>
          <button type="button" className={w.quiet} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className={w.danger}
            onClick={() => void confirm()}
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </footer>
      </fieldset>
    </MutationDialog>
  );
}
