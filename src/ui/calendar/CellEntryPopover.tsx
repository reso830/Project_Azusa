import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { type CalendarMutation, type CalendarView } from './CalendarGrid';
import { formatCalendarDate } from './calendar-date';
import styles from './calendar.module.css';

export function CalendarDialog({
  title,
  mark,
  close,
  children,
}: {
  title: string;
  mark?: boolean;
  close: () => void;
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
      className={styles.dialog}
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

type Member = CalendarView['members'][number];
type Absence = Member['dailyCells'][number]['absences'][number];
type Editor =
  | { kind: 'absence'; record?: Absence }
  | { kind: 'note'; record: Absence }
  | { kind: 'overtime' };

export function CellEntryPopover({
  view,
  member,
  date,
  mutate,
  close,
}: {
  view: CalendarView;
  member: Member;
  date: string;
  mutate: CalendarMutation;
  close: () => void;
}) {
  const cell = member.dailyCells.find((item) => item.date === date);
  const [form, setForm] = useState<Editor>();
  const { busy, message, run } = useCalendarAction(mutate);
  if (!cell) return null;
  const allowedAbsence = !view.days.find((day) => day.date === date)?.isWeekend;
  const existing = form?.kind === 'absence' ? form.record : undefined;
  const overtime = cell.overtime;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    const fields = new FormData(event.currentTarget);
    const note = String(fields.get('note') ?? '').trim() || null;
    if (form.kind === 'note') {
      if (
        await run(`absences/${form.record.id}`, 'PATCH', {
          status: 'cancelled',
          note,
        })
      )
        setForm(undefined);
      return;
    }
    if (form.kind === 'overtime') {
      if (
        await run('overtime', 'PUT', {
          memberId: member.memberId,
          date,
          durationMinutes: Number(fields.get('hours')) * 60,
          note,
        })
      )
        close();
      return;
    }
    const values = {
      absenceTypeId: fields.get('type'),
      date: fields.get('date'),
      portion: fields.get('portion'),
      planned: fields.get('planned') === 'on',
      note,
    };
    const ok = existing
      ? await run(`absences/${existing.id}`, 'PATCH', values)
      : await run('absences', 'POST', { ...values, memberId: member.memberId });
    if (ok) close();
  }

  return (
    <CalendarDialog title="Calendar entry" close={close}>
      <p className={styles.dialogSubtitle}>
        {member.fullName} · {formatCalendarDate(date, true)}
      </p>
      {cell.holiday && (
        <p>
          {cell.holiday.name}
          {cell.holiday.confirmed ? '' : ' (est.)'}
        </p>
      )}
      {message && (
        <p role="alert" className={styles.banner}>
          {message}
        </p>
      )}
      {cell.absences.map((record) => {
        const cancelled = record.status === 'cancelled';
        return (
          <div className={styles.entry} key={record.id}>
            <div>
              <strong>{record.name}</strong> ·{' '}
              {record.portion === 'full'
                ? 'Full day'
                : record.portion.toUpperCase()}{' '}
              · {cancelled ? 'Cancelled' : 'Active'}
              {record.note && <p>{record.note}</p>}
            </div>
            <div className={styles.actions}>
              {cancelled ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(`absences/${record.id}`, 'PATCH', {
                        status: 'active',
                      })
                    }
                    aria-label={`Reactivate ${record.name}`}
                  >
                    Reactivate
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setForm({ kind: 'note', record })}
                    aria-label={`Edit note for ${record.name}`}
                  >
                    Edit note
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setForm({ kind: 'absence', record })}
                    aria-label={`Edit ${record.name}`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(`absences/${record.id}`, 'PATCH', {
                        status: 'cancelled',
                      })
                    }
                    aria-label={`Cancel ${record.name}`}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
      {overtime && (
        <div className={styles.entry}>
          <strong>Planned overtime · {overtime.durationMinutes / 60} h</strong>
          <div className={styles.actions}>
            <button
              type="button"
              disabled={busy}
              onClick={() => setForm({ kind: 'overtime' })}
            >
              Edit overtime
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(
                  `overtime?${new URLSearchParams({ memberId: member.memberId, date })}`,
                  'DELETE',
                )
              }
            >
              Remove overtime
            </button>
          </div>
        </div>
      )}
      {form ? (
        <form
          key={
            form.kind === 'overtime'
              ? form.kind
              : `${form.kind}/${form.record?.id}`
          }
          className={styles.form}
          onSubmit={submit}
        >
          {form.kind === 'absence' && (
            <>
              <label>
                Absence type
                <select
                  name="type"
                  defaultValue={existing?.absenceTypeId}
                  required
                >
                  {view.absenceTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.code} — {type.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date
                <input
                  type="date"
                  name="date"
                  defaultValue={existing?.date ?? date}
                  required
                />
              </label>
              <label>
                Portion
                <select
                  name="portion"
                  defaultValue={existing?.portion ?? 'full'}
                >
                  <option value="full">Full day</option>
                  <option value="am">AM</option>
                  <option value="pm">PM</option>
                </select>
              </label>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  name="planned"
                  defaultChecked={existing?.planned ?? true}
                />
                Planned
              </label>
            </>
          )}
          {form.kind === 'overtime' && (
            <label>
              Hours
              <input
                type="number"
                name="hours"
                min=".25"
                max="24"
                step=".25"
                required
                defaultValue={overtime ? overtime.durationMinutes / 60 : 2}
              />
            </label>
          )}
          <label>
            Note
            <textarea
              name="note"
              defaultValue={
                (form.kind === 'overtime'
                  ? overtime?.note
                  : form.record?.note) ?? ''
              }
            />
          </label>
          <div className={styles.formActions}>
            <button type="button" onClick={() => setForm(undefined)}>
              Back
            </button>
            <button className={styles.primary} disabled={busy}>
              {form.kind === 'note'
                ? 'Save note'
                : form.kind === 'absence'
                  ? 'Save absence'
                  : 'Save overtime'}
            </button>
          </div>
        </form>
      ) : (
        <div className={styles.formActions}>
          {allowedAbsence && (
            <button
              type="button"
              disabled={busy || !view.absenceTypes.length}
              onClick={() => setForm({ kind: 'absence' })}
            >
              Add absence
            </button>
          )}
          {!overtime && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setForm({ kind: 'overtime' })}
            >
              Add overtime
            </button>
          )}
          <button type="button" className={styles.primary} onClick={close}>
            Done
          </button>
        </div>
      )}
    </CalendarDialog>
  );
}
