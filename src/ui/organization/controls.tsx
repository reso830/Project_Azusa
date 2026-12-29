'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './organization.module.css';

export type PanelProps = { onMutated: () => Promise<void> };
export type RecordState = {
  id: string;
  name: string;
  recordStatus: 'active' | 'archived';
};

type DeletionDetails = {
  affectedPiAllocations: {
    teamId: string;
    teamName: string;
    piId: string;
    piName: string;
    overridePct: number;
  }[];
  affectedTeamDefaults: { teamId: string; teamName: string; kind: string }[];
};

class ConfirmationRequired extends Error {
  constructor(
    message: string,
    readonly impact: DeletionDetails,
  ) {
    super(message);
  }
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details: readonly unknown[] = [],
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  signal?: AbortSignal,
  method = 'GET',
  data?: object,
): Promise<T> {
  const response = await fetch(
    path.startsWith('/') ? path : `/api/organization/${path}`,
    {
      signal,
      method,
      cache: 'no-store',
      ...(data && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    },
  );
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const error = payload?.error;
    if (error?.code === 'CONFIRMATION_REQUIRED' && error.details?.[0])
      throw new ConfirmationRequired(error.message, error.details[0]);
    const details = (error?.details ?? []) as { message?: string }[];
    const fieldMessages = details.flatMap(({ message }) =>
      message ? [message] : [],
    );
    throw new ApiRequestError(
      fieldMessages.length
        ? fieldMessages.join('. ')
        : (error?.message ?? 'Organization data is unavailable.'),
      response.status,
      details,
    );
  }
  return response.json() as Promise<T>;
}

export function useRows<T>(path: string | null, revision: number) {
  const [result, setResult] = useState<{
    path: string;
    rows: T[];
    error?: string;
  }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T[]>(path, controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) setResult({ path, rows });
      },
      (error) => {
        if (!controller.signal.aborted)
          setResult({ path, rows: [], error: error.message });
      },
    );
    return () => controller.abort();
  }, [path, revision, retry]);
  const current = result?.path === path ? result : undefined;
  return {
    rows: current?.rows ?? [],
    loading: Boolean(path && !current),
    error: current?.error,
    retry: () => {
      setResult(undefined);
      setRetry((value) => value + 1);
    },
  };
}

export function useWrites(onMutated: PanelProps['onMutated']) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{
    message: string;
    target?: string;
    impact?: DeletionDetails;
  }>();
  async function write(
    path: string,
    method: string,
    data?: object,
    target?: string,
  ) {
    setBusy(true);
    setError(undefined);
    try {
      await api(path, undefined, method, data);
      setRevision((value) => value + 1);
      void onMutated();
      return true;
    } catch (cause) {
      setError({
        target,
        impact:
          cause instanceof ConfirmationRequired ? cause.impact : undefined,
        message:
          cause instanceof Error
            ? cause.message
            : 'The change could not be saved.',
      });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    impactFor: (target: string) =>
      error?.target === target ? error.impact : undefined,
    revision,
    busy,
    write,
    errorFor: (target?: string) =>
      error?.target === target ? error?.message : undefined,
    clearError: () => setError(undefined),
  };
}

export type Writes = ReturnType<typeof useWrites>;

export function RowsState({
  data,
  empty,
}: {
  data: { loading: boolean; error?: string; retry: () => void };
  empty?: ReactNode;
}) {
  if (data.loading)
    return (
      <p role="status" className={styles.muted}>
        Loading…
      </p>
    );
  if (data.error)
    return (
      <div role="alert" className={styles.error}>
        {data.error}{' '}
        <button type="button" onClick={data.retry}>
          Retry
        </button>
      </div>
    );
  return empty ? <p className={styles.muted}>{empty}</p> : null;
}

export function AddButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.add}
      onClick={onClick}
      disabled={disabled}
    >
      <KumikoIcon name="add" size={16} />
      {label}
    </button>
  );
}

export function ArchiveToggle({
  checked,
  change,
  label = 'Show archived',
}: {
  checked: boolean;
  change: (checked: boolean) => void;
  label?: string;
}) {
  return (
    <label className={styles.toggle}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => change(event.target.checked)}
      />
      {label}
    </label>
  );
}

export function Picker({
  label,
  name,
  value,
  defaultValue,
  change,
  options,
  placeholder,
  required,
}: {
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  change?: (value: string) => void;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <span className={styles.picker}>
        <select
          id={id}
          name={name}
          value={value}
          defaultValue={defaultValue}
          onChange={change ? (event) => change(event.target.value) : undefined}
          required={required}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <KumikoIcon name="chevron" size={13} />
      </span>
    </div>
  );
}

export function optionsFor(records: readonly { id: string; name: string }[]) {
  return records.map(({ id, name }) => ({ value: id, label: name }));
}

export function Field({
  label,
  name,
  value,
  type = 'text',
  required,
  readOnly,
  step,
  min,
  max,
}: {
  label: string;
  name: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  readOnly?: boolean;
  step?: string;
  min?: string;
  max?: string;
}) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        name={name}
        defaultValue={value}
        type={type}
        required={required}
        readOnly={readOnly}
        step={step}
        min={min}
        max={max}
      />
    </label>
  );
}

export function MutationDialog({
  title,
  subtitle,
  className,
  busy,
  close,
  children,
}: {
  title: ReactNode;
  subtitle?: string;
  className?: string;
  busy: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // Close before React removes the dialog so the browser can restore focus.
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={className ? `${styles.dialog} ${className}` : styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <h3 id={titleId}>{title}</h3>
      {subtitle && <p className={styles.dialogSubtitle}>{subtitle}</p>}
      {children}
    </dialog>
  );
}

export function Editor({
  title,
  subtitle,
  dialogClassName,
  submitLabel = 'Save',
  busy,
  error,
  submit,
  close,
  children,
}: {
  title: string;
  subtitle?: string;
  dialogClassName?: string;
  submitLabel?: string;
  busy: boolean;
  error?: string;
  submit: (data: FormData) => Promise<boolean>;
  close: () => void;
  children: ReactNode;
}) {
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await submit(new FormData(event.currentTarget))) close();
  }
  return (
    <MutationDialog
      title={title}
      subtitle={subtitle}
      className={dialogClassName}
      busy={busy}
      close={close}
    >
      <form className={styles.editor} aria-label={title} onSubmit={save}>
        <fieldset disabled={busy}>
          <div className={styles.fields}>{children}</div>
          <WriteError error={error} />
          <div className={styles.actions}>
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button type="submit" className={styles.primary}>
              {busy ? 'Saving…' : submitLabel}
            </button>
          </div>
        </fieldset>
      </form>
    </MutationDialog>
  );
}

export function closeActionDisclosure(details: HTMLDetailsElement | null) {
  if (!details) return;
  details.open = false;
  details.querySelector('summary')?.focus();
}

export function useDismissActionDisclosure(
  menu: RefObject<HTMLDetailsElement | null>,
) {
  useEffect(() => {
    function dismissOutside(event: MouseEvent) {
      const details = menu.current;
      if (details?.open && !details.contains(event.target as Node))
        details.open = false;
    }
    function dismissOnEscape(event: KeyboardEvent) {
      const details = menu.current;
      if (event.key !== 'Escape' || !details?.open) return;
      details.open = false;
      if (details.contains(document.activeElement))
        details.querySelector('summary')?.focus();
    }
    document.addEventListener('click', dismissOutside, true);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [menu]);
}

export function RecordActions({
  record,
  resource,
  writes,
  edit,
  editLabel = 'Edit',
  inspect,
  allowDelete = true,
  deleteDisabled,
  deleteLabel,
  deleteActionLabel = 'Delete',
  deleteDescription,
  extraActions = [],
  actionsAfterEdit = [],
  archiveDescription,
  icon,
  className,
  dialogClassName,
}: {
  record: RecordState | { id: string; name: string };
  resource: string;
  writes: Writes;
  edit?: () => void;
  editLabel?: string;
  inspect?: () => void;
  allowDelete?: boolean;
  deleteDisabled?: string;
  deleteLabel?: string;
  deleteActionLabel?: string;
  deleteDescription?: ReactNode;
  archiveDescription?: ReactNode;
  icon?: boolean;
  className?: string;
  dialogClassName?: string;
  extraActions?: readonly RecordAction[];
  actionsAfterEdit?: readonly RecordAction[];
}) {
  const archived =
    'recordStatus' in record && record.recordStatus === 'archived';
  const [action, setAction] = useState<'delete' | 'status'>();
  const menu = useRef<HTMLDetailsElement>(null);
  useDismissActionDisclosure(menu);
  const deleteReasonId = useId();
  const target = resource + '/' + record.id;
  const impact = writes.impactFor(target);
  const statusAction = archived ? 'Reactivate' : 'Archive';

  function select(callback: () => void) {
    closeActionDisclosure(menu.current);
    writes.clearError();
    callback();
  }

  function close() {
    writes.clearError();
    setAction(undefined);
  }
  async function confirm() {
    const ok =
      action === 'delete'
        ? await writes.write(
            impact ? target + '?confirm=true' : target,
            'DELETE',
            undefined,
            target,
          )
        : await writes.write(
            target,
            'PATCH',
            { recordStatus: archived ? 'active' : 'archived' },
            target,
          );
    if (ok) close();
  }

  function showActions(actions: readonly RecordAction[]) {
    return actions.map(({ label, onClick, disabled, reason }) => (
      <button
        key={label}
        type="button"
        disabled={disabled || writes.busy}
        onClick={() => select(onClick)}
      >
        {label}
        {reason && <small className={styles.actionReason}>{reason}</small>}
      </button>
    ));
  }

  return (
    <div className={styles.actions}>
      <details
        ref={menu}
        className={
          className ? `${styles.recordMenu} ${className}` : styles.recordMenu
        }
      >
        <summary aria-label={`Actions for ${record.name}`}>
          {icon ? <KumikoIcon name="more" size={16} /> : '⋯'}
        </summary>
        <div className={styles.recordMenuItems}>
          {showActions(extraActions)}
          {inspect && (
            <button type="button" onClick={() => select(inspect)}>
              View holidays
            </button>
          )}
          {edit && (
            <button
              type="button"
              onClick={() => select(edit)}
              disabled={writes.busy}
            >
              {editLabel}
            </button>
          )}
          {showActions(actionsAfterEdit)}
          {'recordStatus' in record && (
            <button
              type="button"
              disabled={writes.busy}
              onClick={() => select(() => setAction('status'))}
            >
              {statusAction}
            </button>
          )}
          {allowDelete && (
            <button
              type="button"
              disabled={writes.busy || Boolean(deleteDisabled)}
              aria-label={deleteActionLabel}
              aria-describedby={deleteDisabled ? deleteReasonId : undefined}
              onClick={() => select(() => setAction('delete'))}
            >
              {deleteActionLabel}
              {deleteDisabled && (
                <small className={styles.actionReason} id={deleteReasonId}>
                  {deleteDisabled}
                </small>
              )}
            </button>
          )}
        </div>
      </details>
      {action ? (
        <MutationDialog
          title={`${action === 'delete' ? 'Delete' : statusAction} ${record.name}${dialogClassName ? '?' : ''}`}
          className={dialogClassName}
          busy={writes.busy}
          close={close}
        >
          {action === 'status' &&
            !archived &&
            archiveDescription &&
            (typeof archiveDescription === 'string' ? (
              <p>{archiveDescription}</p>
            ) : (
              archiveDescription
            ))}
          {action === 'delete' && deleteDescription}
          {impact ? (
            <div className={styles.confirmImpact}>
              <p>{writes.errorFor(target)}</p>
              {impact.affectedPiAllocations.length > 0 && (
                <>
                  <h4>Affected PI allocations</h4>
                  <ul>
                    {impact.affectedPiAllocations.map((row, index) => (
                      <li key={`${row.teamId}:${row.piId}:${index}`}>
                        {row.teamName} · {row.piName} · {row.overridePct}%
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {impact.affectedTeamDefaults.length > 0 && (
                <>
                  <h4>Affected Team defaults</h4>
                  <ul>
                    {impact.affectedTeamDefaults.map((row) => (
                      <li key={`${row.teamId}:${row.kind}`}>
                        {row.teamName} ·{' '}
                        {row.kind === 'allocation'
                          ? 'Team allocation defaults'
                          : 'Overhead deduction defaults'}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {resource === '/api/categories' && (
                <p>Remaining PIs may need rebalancing to 100%.</p>
              )}
            </div>
          ) : (
            <WriteError error={writes.errorFor(target)} />
          )}
          <div className={styles.actions}>
            <button type="button" onClick={close} disabled={writes.busy}>
              Cancel
            </button>
            <button
              type="button"
              className={
                action === 'delete' && deleteLabel
                  ? styles.danger
                  : styles.primary
              }
              onClick={() => void confirm()}
              disabled={writes.busy}
            >
              {action === 'delete'
                ? impact
                  ? 'Delete and discard configuration'
                  : (deleteLabel ?? 'Confirm delete')
                : statusAction}
            </button>
          </div>
        </MutationDialog>
      ) : (
        <WriteError error={writes.errorFor(target)} />
      )}
    </div>
  );
}

type RecordAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  reason?: string;
};

function WriteError({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className={styles.error}>
      {error}
    </p>
  ) : null;
}

export function displayStatus(value: string) {
  return value.replaceAll('_', ' ').replace(/^./, (char) => char.toUpperCase());
}
