import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import { type CalendarMutation, type CalendarView } from './CalendarGrid';
import { formatCalendarDate, formatCalendarDateRange } from './calendar-date';
import styles from './calendar.module.css';

export function CalendarDialog({
  title,
  sprint,
  close,
  className,
  children,
}: {
  title: string;
  sprint?: Pick<CalendarView, 'team' | 'iteration'>;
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
        <h2 id={id}>{title}</h2>
        {sprint && (
          <div className={styles.dialogSprint}>
            <strong>{sprint.team.name}</strong>
            <span>
              {sprint.iteration.name.startsWith('Sprint ')
                ? sprint.iteration.name
                : `Sprint ${sprint.iteration.name}`}
              {' · '}
              {formatCalendarDateRange(
                sprint.iteration.scheduledStartDate,
                sprint.iteration.scheduledEndDate,
              )}
            </span>
          </div>
        )}
      </header>
      {children}
    </dialog>
  );
}

export function CalendarDateSelect({
  date,
  days,
  onChange,
}: {
  date: string;
  days: CalendarView['days'];
  onChange: (date: string) => void;
}) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>Date</span>
      <span className={styles.dateControl}>
        <select
          value={date}
          onChange={(event) => onChange(event.target.value)}
          required
        >
          {days.map(({ date }) => (
            <option value={date} key={date}>
              {formatCalendarDate(date, true)}
            </option>
          ))}
        </select>
        <KumikoIcon name="calendar" size={16} color="#67635C" />
      </span>
    </label>
  );
}

export function CalendarHoursInput({
  id,
  name,
  value,
  change,
  minimum,
}: {
  id: string;
  name: string;
  value: string;
  change: (value: string) => void;
  minimum?: number;
}) {
  const lower = minimum ?? 1;
  function step(amount: number) {
    change(Math.min(24, Math.max(lower, Number(value) + amount)).toFixed(2));
  }
  return (
    <div className={styles.entryHours}>
      <button
        type="button"
        aria-label="Decrease hours"
        disabled={Number(value) <= lower}
        onClick={() => step(-0.25)}
      >
        −
      </button>
      <input
        type="number"
        name={name}
        id={id}
        min={minimum}
        max="24"
        step=".25"
        value={value}
        onChange={(event) => change(event.target.value)}
        required
      />
      <button
        type="button"
        aria-label="Increase hours"
        disabled={Number(value) >= 24}
        onClick={() => step(0.25)}
      >
        +
      </button>
      <span aria-hidden="true">h</span>
    </div>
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
