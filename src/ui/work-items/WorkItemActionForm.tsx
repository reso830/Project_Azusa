'use client';

import { useRef, useState, type ReactNode } from 'react';
import { api, MutationDialog } from '../organization/controls';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import type { WorkItemCategory } from '@/domain/work-items/layout';
import styles from './work-items.module.css';

export type DevelopmentCategory = WorkItemCategory & {
  id: string;
  name: string;
  shortLabel: string;
  color: string;
  kind: 'development';
  recordStatus: 'active';
  semanticRole: NonNullable<WorkItemCategory['semanticRole']>;
};

export async function readDevelopmentCategories(
  trainId: string,
  signal?: AbortSignal,
) {
  const { categories } = await api<{
    categories: (WorkItemCategory & { recordStatus: string })[];
  }>(`/api/categories?trainId=${encodeURIComponent(trainId)}`, signal);
  return categories.filter(
    (row): row is DevelopmentCategory =>
      row.kind === 'development' &&
      row.recordStatus === 'active' &&
      row.semanticRole !== null,
  );
}

export type ActionDialogProps = {
  detail: WorkItemDetail;
  clockQuery: string;
  close: () => void;
  saved: (detail: WorkItemDetail) => void;
};
export const workItemPath = (id: string) =>
  `/api/work-items/${encodeURIComponent(id)}`;

export function WorkItemActionForm({
  title,
  label,
  close,
  submit,
  children,
  disabled,
  danger,
  issue,
}: {
  title: string;
  label: string;
  close: () => void;
  submit: (form: FormData) => Promise<void>;
  children: ReactNode;
  disabled?: boolean;
  danger?: boolean;
  issue?: string;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  function cancel() {
    if (!writing.current) close();
  }
  return (
    <MutationDialog
      title={title}
      busy={busy}
      close={cancel}
      className={styles.actionDialog}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (disabled || writing.current) return;
          const data = new FormData(event.currentTarget);
          writing.current = true;
          setBusy(true);
          setError('');
          try {
            await submit(data);
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : 'The change could not be saved.',
            );
          } finally {
            writing.current = false;
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          {children}
          {(error || issue) && (
            <p role="alert" className={styles.error}>
              {error || issue}
            </p>
          )}
          <footer className={styles.dialogFooter}>
            <button type="button" className={styles.quiet} onClick={cancel}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={disabled}
              className={danger ? styles.danger : styles.primary}
            >
              {busy ? 'Saving…' : label}
            </button>
          </footer>
        </fieldset>
      </form>
    </MutationDialog>
  );
}
