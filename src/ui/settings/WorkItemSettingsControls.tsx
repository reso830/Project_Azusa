'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, MutationDialog } from '../organization/controls';
import organization from '../organization/organization.module.css';
import { RegistryToast } from '../registry/RegistryToast';
import detail from './settings-detail.module.css';
import styles from './settings.module.css';

export function useWorkItemSettings<T>(url: string) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);
  const [toast, setToast] = useState<{ message: string }>();
  const writing = useRef(false);
  const dismissToast = useCallback(() => setToast(undefined), []);

  const retry = useCallback(() => {
    setLoading(true);
    setReadError(undefined);
    reload((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void api<T>(url, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((cause: Error) => {
        if (controller.signal.aborted) return;
        setData(undefined);
        setReadError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [url, revision]);

  async function write(
    message: string,
    path: string,
    method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    body?: object,
  ) {
    if (writing.current || loading) return false;
    writing.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await api(path, undefined, method, body);
      retry();
      setToast({ message });
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'The change could not be saved.',
      );
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return {
    data,
    loadState: {
      loading: loading && data === undefined,
      error: readError,
      retry,
    },
    busy,
    pending: loading || busy,
    error,
    clearError: () => setError(undefined),
    write,
    feedback: toast && <RegistryToast toast={toast} dismiss={dismissToast} />,
  };
}

export function WorkItemSettingsDialog({
  title,
  subtitle,
  submitLabel,
  danger,
  busy,
  disabled,
  error,
  close,
  submit,
  children,
}: {
  title: string;
  subtitle?: string;
  submitLabel: string;
  danger?: boolean;
  busy: boolean;
  disabled?: boolean;
  error?: string;
  close: () => void;
  submit: (data: FormData) => Promise<boolean>;
  children: ReactNode;
}) {
  return (
    <MutationDialog
      title={title}
      subtitle={subtitle}
      busy={busy}
      close={close}
      className={`${organization.settingsDialog} ${detail.workItemSettingsDialog}`}
    >
      <form
        className={organization.editor}
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            !busy &&
            !disabled &&
            (await submit(new FormData(event.currentTarget)))
          )
            close();
        }}
      >
        <fieldset disabled={busy}>
          {children}
          {error && (
            <div className={styles.problem} role="alert">
              {error}
            </div>
          )}
          <div className={organization.actions}>
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={disabled}
              data-danger={danger || undefined}
              className={danger ? organization.danger : organization.primary}
            >
              {busy ? 'Saving…' : submitLabel}
            </button>
          </div>
        </fieldset>
      </form>
    </MutationDialog>
  );
}
