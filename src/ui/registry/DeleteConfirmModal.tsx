'use client';

import { api, MutationDialog } from '../organization/controls';
import { useRegistryAction } from './registry-form';
import styles from './registry.module.css';

export function DeleteConfirmModal({
  target,
  close,
  onSaved,
}: {
  target: { id: string; name: string; kind: 'Project' | 'Feature' };
  close: () => void;
  onSaved: () => void;
}) {
  const action = useRegistryAction();
  async function confirm() {
    const deleted = await action.run(async () => {
      await api(
        `/api/registry/${target.kind === 'Project' ? 'projects' : 'features'}/${target.id}`,
        undefined,
        'DELETE',
      );
      onSaved();
      return true;
    });
    if (deleted) close();
  }
  return (
    <MutationDialog
      title={`Delete ${target.kind}`}
      className={styles.dialog}
      busy={action.busy}
      close={close}
    >
      <p>
        Delete <strong>{target.name}</strong>? This action is permanent and
        cannot be undone.
      </p>
      {action.error && (
        <p className={styles.error} role="alert">
          {action.error}
        </p>
      )}
      <div className={styles.dialogActions}>
        <button type="button" onClick={close} disabled={action.busy}>
          Cancel
        </button>
        <button
          type="button"
          className={styles.danger}
          onClick={confirm}
          disabled={action.busy}
        >
          {action.busy ? 'Deleting…' : `Delete ${target.kind}`}
        </button>
      </div>
    </MutationDialog>
  );
}
