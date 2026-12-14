'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './work-items.module.css';

export type WorkItemWrite = (
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  data?: object,
) => Promise<boolean>;

export function WorkItemTabs<T extends string>({
  label,
  tabs,
  value,
  select,
  children,
}: {
  label: string;
  tabs: readonly { id: T; label: string; count?: string }[];
  value: T;
  select: (id: T) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <>
      <div role="tablist" aria-label={label} className={styles.tabs}>
        {tabs.map((tab, index) => (
          <button
            type="button"
            key={tab.id}
            role="tab"
            aria-selected={value === tab.id}
            tabIndex={value === tab.id ? 0 : -1}
            id={id + tab.id}
            aria-controls={id + '-panel-' + tab.id}
            onClick={() => select(tab.id)}
            onKeyDown={(event) => {
              const offsets: Record<string, number | undefined> = {
                ArrowRight: 1,
                ArrowLeft: -1,
              };
              const move = offsets[event.key];
              const target =
                event.key === 'Home'
                  ? tabs[0]
                  : event.key === 'End'
                    ? tabs.at(-1)
                    : move === undefined
                      ? undefined
                      : tabs[(index + move + tabs.length) % tabs.length];
              if (!target) return;
              event.preventDefault();
              select(target.id);
              document.getElementById(id + target.id)?.focus();
            }}
          >
            {tab.label}
            {tab.count && <span>{tab.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={id + '-panel-' + tab.id}
          role="tabpanel"
          aria-labelledby={id + tab.id}
          hidden={tab.id !== value}
          tabIndex={tab.id === value ? 0 : undefined}
        >
          {tab.id === value && children}
        </div>
      ))}
    </>
  );
}

export function InlineEntry({
  label,
  initial = '',
  submitLabel,
  cancel,
  save,
  busy,
  multiline,
  prefix,
  allowBlank,
}: {
  label: string;
  initial?: string;
  submitLabel: string;
  cancel: () => void;
  save: (value: string) => Promise<boolean>;
  busy: boolean;
  multiline?: boolean;
  prefix?: ReactNode;
  allowBlank?: boolean;
}) {
  const [value, setValue] = useState(initial);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy && (allowBlank || value.trim()) && (await save(value.trim())))
      cancel();
  }
  const props = {
    'aria-label': label,
    value,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => setValue(event.target.value),
    readOnly: busy,
    autoFocus: true,
  };
  return (
    <form
      className={styles.entry}
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      }}
    >
      {prefix}
      {multiline ? <textarea {...props} rows={3} /> : <input {...props} />}
      <button
        className={styles.quiet}
        type="button"
        disabled={busy}
        onClick={cancel}
      >
        Cancel
      </button>
      <button
        className={styles.primary}
        type="submit"
        disabled={busy || (!allowBlank && !value.trim())}
      >
        {submitLabel}
      </button>
    </form>
  );
}

export function EditButton({
  label,
  edit,
  disabled,
}: {
  label: string;
  edit: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.accent}
      aria-label={`Edit ${label}`}
      disabled={disabled}
      onClick={edit}
    >
      <KumikoIcon name="edit" size={14} />
      Edit
    </button>
  );
}

export function AuditTime({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(value))}
    </time>
  );
}
