'use client';

import { useRef, useState } from 'react';
import { api, MutationDialog } from '../organization/controls';
import w from '../work-items/work-items.module.css';
import s from './dependencies.module.css';
import type { ExternalRecord, InternalRecord } from './types';

export const keyList = (items: readonly { workItemKey: string }[]) =>
  new Intl.ListFormat('en', { type: 'conjunction' }).format(
    items.map((i) => i.workItemKey),
  );

function consequence(target: InternalRecord | ExternalRecord) {
  if ('from' in target)
    return `${target.to.workItemKey} will no longer depend on ${target.from.workItemKey}. Both work items stay.`;
  const { title, provider, direction, linkedWorkItems } = target;
  if (!linkedWorkItems.length)
    return `“${title}” will be deleted. No work items are linked to it.`;
  const keys = keyList(linkedWorkItems);
  return (
    `“${title}” will be deleted, and ` +
    (direction === 'predecessor'
      ? `${keys} will no longer depend on it.`
      : `${provider} will no longer depend on ${keys}.`)
  );
}

export function DeleteDependencyDialog({
  target,
  close,
  deleted,
  refresh,
}: {
  target: InternalRecord | ExternalRecord;
  close: () => void;
  deleted: () => void;
  refresh: (cause: unknown) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);
  async function confirm() {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    const shared = {
      confirmed: true,
      expectedLinkedRiskIds: target.linkedRisks.map((r) => r.id),
    };
    try {
      if ('from' in target)
        await api(`/api/dependencies/${target.id}`, undefined, 'DELETE', {
          ...shared,
          expectedFromWorkItemId: target.from.id,
          expectedToWorkItemId: target.to.id,
        });
      else
        await api(
          `/api/external-dependencies/${target.id}`,
          undefined,
          'DELETE',
          {
            ...shared,
            expectedMutationVersion: target.mutationVersion,
            expectedLinkedWorkItemIds: target.linkedWorkItems.map((i) => i.id),
          },
        );
      deleted();
    } catch (cause) {
      // A 409 means something changed since this was shown: show the current state.
      setError(cause instanceof Error ? cause.message : 'Delete failed.');
      await refresh(cause).catch(() => {});
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  return (
    <MutationDialog
      title="Delete this dependency?"
      busy={busy}
      close={() => !writing.current && close()}
      className={s.dialog + ' ' + s.deleteDialog}
    >
      <fieldset disabled={busy}>
        <p>{consequence(target)} This can’t be undone.</p>
        {target.linkedRisks.length > 0 && (
          <div>
            <p>Its links to these risks go with it; the risks stay.</p>
            <ul aria-label="Affected risks">
              {target.linkedRisks.map((r) => (
                <li key={r.id}>
                  {r.riskKey} · {r.title}
                </li>
              ))}
            </ul>
          </div>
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
            {busy ? 'Deleting…' : 'Delete dependency'}
          </button>
        </footer>
      </fieldset>
    </MutationDialog>
  );
}
