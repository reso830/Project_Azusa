import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { type CalendarMutation } from './CalendarGrid';
import styles from './calendar.module.css';

export function CalendarDialog({
  title,
  mark,
  close,
  className,
  children,
}: {
  title: string;
  mark?: boolean;
  close: () => void;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    node.showModal();
    return () => {
      node.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      className={className ? `${styles.dialog} ${className}` : styles.dialog}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header className={styles.dialogTitle}>
        {mark && <span className={styles.milestoneSwatch} aria-hidden="true" />}
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className={styles.close}
          onClick={close}
          aria-label="Close"
        >
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function useCalendarAction(mutate: CalendarMutation) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const run: CalendarMutation = async (...args) => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      return await mutate(...args);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'The calendar change could not be saved.',
      );
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return { busy, message, run };
}
