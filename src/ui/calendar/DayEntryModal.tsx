'use client';

import { useId, useState, type FormEvent } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { CalendarMutation, CalendarView } from './CalendarGrid';
import {
  CalendarDialog,
  CalendarHoursInput,
  useCalendarAction,
} from './CellEntryPopover';
import styles from './calendar.module.css';

type Member = CalendarView['members'][number];
type EntryMember = Pick<
  Member,
  'memberId' | 'fullName' | 'initials' | 'avatarColor' | 'location'
>;
type Cell = Member['dailyCells'][number];
type RecordEntry =
  | { type: 'absence'; record: Cell['absences'][number] }
  | { type: 'overtime'; record: NonNullable<Cell['overtime']> };
type EntryType = RecordEntry['type'];

export function DayEntryModal({
  member: initialMember,
  memberOptions,
  initialDate,
  today,
  teamName,
  entryPoint,
  existingEntries,
  absenceTypes,
  mutate,
  onSaved,
  onClose,
}: {
  member: EntryMember;
  memberOptions?: readonly EntryMember[];
  initialDate: string;
  today: string;
  teamName: string;
  entryPoint: 'calendar' | 'capacity' | 'sprint_planning';
  existingEntries?: Pick<Cell, 'absences' | 'overtime' | 'actualOvertime'>;
  absenceTypes: CalendarView['absenceTypes'];
  mutate: CalendarMutation;
  onSaved?: () => void;
  onClose: () => void;
}) {
  const [memberId, selectMember] = useState(initialMember.memberId);
  const hoursId = useId();
  const member =
    memberOptions?.find((item) => item.memberId === memberId) ?? initialMember;
  const entries: RecordEntry[] = [
    ...(existingEntries?.absences ?? []).map((record) => ({
      type: 'absence' as const,
      record,
    })),
  ];
  for (const record of [
    existingEntries?.overtime,
    existingEntries?.actualOvertime,
  ])
    if (record) entries.push({ type: 'overtime', record });

  const [selection, select] = useState<RecordEntry | 'add' | 'list'>(
    entries.length === 1 ? entries[0]! : entries.length > 1 ? 'list' : 'add',
  );
  const { busy, message, run } = useCalendarAction(mutate);
  const editing = typeof selection === 'object';
  const absence =
    editing && selection.type === 'absence' ? selection.record : undefined;
  const overtime =
    editing && selection.type === 'overtime' ? selection.record : undefined;
  const [type, setType] = useState<EntryType>(
    entryPoint === 'sprint_planning' ? 'overtime' : 'absence',
  );
  const [date, setDate] = useState(initialDate);
  const [toDate, setToDate] = useState(initialDate);
  const [hours, setHours] = useState(() =>
    typeof selection === 'object' && selection.type === 'overtime'
      ? (selection.record.durationMinutes / 60).toFixed(2)
      : '1.50',
  );
  const [validation, setValidation] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const mode = editing ? selection.type : type;
  const overtimeKind =
    overtime?.kind ??
    (entryPoint !== 'sprint_planning' && date < today ? 'actual' : 'planned');

  function open(next: RecordEntry | 'add' | 'list') {
    select(next);
    setType(entryPoint === 'sprint_planning' ? 'overtime' : 'absence');
    setDate(typeof next === 'object' ? next.record.date : initialDate);
    setToDate(initialDate);
    setHours(
      next !== 'add' && next !== 'list' && next.type === 'overtime'
        ? (next.record.durationMinutes / 60).toFixed(2)
        : '1.50',
    );
    setValidation('');
    setConfirmDelete(false);
  }

  function saved() {
    onSaved?.();
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation('');
    const fields = new FormData(event.currentTarget);
    const note = String(fields.get('note') ?? '').trim() || null;
    if (mode === 'overtime') {
      const chosenDate = String(fields.get('date'));
      const durationMinutes = Number(fields.get('hours')) * 60;
      const changed = durationMinutes !== overtime?.durationMinutes;
      if (
        changed &&
        (durationMinutes < 60 ||
          durationMinutes > 1440 ||
          durationMinutes % 15 !== 0)
      ) {
        setValidation('Enter 1 to 24 hours in quarter-hour steps.');
        return;
      }
      const ok = overtime
        ? await run('overtime/' + overtime.id, 'PATCH', {
            note,
            ...(chosenDate !== overtime.date && { date: chosenDate }),
            ...(changed && { durationMinutes }),
          })
        : await run('overtime', 'PUT', {
            memberId: member.memberId,
            date: chosenDate,
            durationMinutes,
            kind: overtimeKind,
            note,
          });
      if (ok) saved();
      return;
    }
    const values = {
      absenceTypeId: fields.get('type'),
      portion: fields.get('portion'),
      planned: fields.get('planned') === 'true',
      note,
    };
    const ok = absence
      ? await run(
          'absences/' + absence.id,
          'PATCH',
          absence.status === 'cancelled'
            ? { status: 'cancelled', note }
            : { ...values, date: fields.get('date') },
        )
      : await run('absences', 'POST', {
          ...values,
          memberId: member.memberId,
          fromDate: fields.get('from'),
          toDate: fields.get('to'),
        });
    if (ok) saved();
  }

  async function changeAbsence(
    status: 'active' | 'cancelled',
    form: HTMLFormElement | null,
  ) {
    if (!absence) return;
    const note = form
      ? String(new FormData(form).get('note') ?? '').trim() || null
      : absence.note;
    if (
      await run('absences/' + absence.id, 'PATCH', {
        status,
        ...(status === 'cancelled' && { note }),
      })
    )
      saved();
  }

  const removePath = overtime
    ? 'overtime/' + overtime.id
    : absence
      ? 'absences/' + absence.id
      : '';

  return (
    <CalendarDialog
      title={
        selection === 'list'
          ? 'Day entries'
          : editing
            ? 'Edit entry'
            : 'Add entry'
      }
      close={onClose}
      className={styles.dayEntry}
    >
      <div className={styles.dayEntryPerson}>
        <span
          className={styles.dayEntryAvatar}
          style={{ backgroundColor: member.avatarColor ?? '#585c65' }}
          aria-hidden="true"
        >
          {member.initials}
        </span>
        <span>
          <strong>{member.fullName}</strong>
          <span className={styles.dayEntryTeam}>
            {teamName} <span>{member.location.code}</span>
          </span>
        </span>
      </div>
      {memberOptions && memberOptions.length > 1 && (
        <label className={styles.field}>
          Member
          <select
            value={memberId}
            onChange={(event) => selectMember(event.target.value)}
            disabled={busy}
          >
            {memberOptions.map((item) => (
              <option key={item.memberId} value={item.memberId}>
                {item.fullName}
              </option>
            ))}
          </select>
        </label>
      )}
      {entries.length > 0 && selection !== 'list' && (
        <button
          className={styles.entryBack}
          type="button"
          onClick={() => open('list')}
        >
          View day entries
        </button>
      )}
      {(message || validation) && (
        <p className={styles.banner} role="alert">
          {validation || message}
        </p>
      )}
      {selection === 'list' ? (
        <>
          {entries.map((entry) => {
            const label =
              entry.type === 'overtime'
                ? (entry.record.kind === 'actual' ? 'Actual' : 'Planned') +
                  ' overtime · ' +
                  entry.record.durationMinutes / 60 +
                  ' h'
                : entry.record.name +
                  ' · ' +
                  (entry.record.portion === 'full'
                    ? 'Full day'
                    : entry.record.portion.toUpperCase()) +
                  (entry.record.status === 'cancelled' ? ' · Cancelled' : '');
            return (
              <div className={styles.entry} key={entry.record.id}>
                <div>
                  <strong>{label}</strong>
                  {entry.record.note && <p>{entry.record.note}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => open(entry)}
                  aria-label={'Edit ' + label}
                >
                  Edit
                </button>
              </div>
            );
          })}
          <div className={styles.formActions}>
            <button
              className={styles.primary}
              type="button"
              onClick={() => open('add')}
            >
              Add entry
            </button>
          </div>
        </>
      ) : (
        <form
          className={styles.form}
          key={editing ? selection.record.id : mode}
          onSubmit={submit}
        >
          {!editing && (
            <div
              className={styles.dayEntrySwitch}
              role="group"
              aria-label="Entry type"
            >
              <button
                type="button"
                aria-pressed={mode === 'absence'}
                onClick={() => {
                  setType('absence');
                  setValidation('');
                }}
              >
                Day off
              </button>
              <button
                type="button"
                aria-pressed={mode === 'overtime'}
                onClick={() => {
                  setType('overtime');
                  setValidation('');
                }}
              >
                Overtime
              </button>
            </div>
          )}
          {mode === 'absence' ? (
            <>
              {absence ? (
                <label>
                  Date
                  <span className={styles.dateControl}>
                    <input
                      type="date"
                      name="date"
                      defaultValue={absence.date}
                      disabled={absence.status === 'cancelled'}
                      required
                    />
                    <KumikoIcon name="calendar" size={16} color="#67635C" />
                  </span>
                </label>
              ) : (
                <div className={styles.dayEntryFields}>
                  <label>
                    From
                    <span className={styles.dateControl}>
                      <input
                        type="date"
                        name="from"
                        value={date}
                        onChange={(event) => {
                          const value = event.target.value;
                          setDate(value);
                          if (!toDate || value > toDate) setToDate(value);
                        }}
                        required
                      />
                      <KumikoIcon name="calendar" size={16} color="#67635C" />
                    </span>
                  </label>
                  <label>
                    To
                    <span className={styles.dateControl}>
                      <input
                        type="date"
                        name="to"
                        value={toDate}
                        onChange={(event) => setToDate(event.target.value)}
                        min={date}
                        required
                      />
                      <KumikoIcon name="calendar" size={16} color="#67635C" />
                    </span>
                  </label>
                </div>
              )}
              <label>
                Type
                <span className={styles.dateControl}>
                  <select
                    name="type"
                    defaultValue={
                      absence?.absenceTypeId ??
                      absenceTypes.find(({ code }) => code === 'AL')?.id
                    }
                    disabled={absence?.status === 'cancelled'}
                    required
                  >
                    {absenceTypes.map(({ id, name, code }) => (
                      <option key={id} value={id}>
                        {name} ({code})
                      </option>
                    ))}
                  </select>
                  <KumikoIcon name="chevron" size={13} color="#67635C" />
                </span>
              </label>
              <div className={styles.dayEntryFields}>
                <fieldset
                  className={styles.entryOptions}
                  disabled={absence?.status === 'cancelled'}
                >
                  <legend>Portion</legend>
                  <div className={styles.dayEntrySwitch}>
                    {(
                      [
                        ['full', 'Full day'],
                        ['am', 'AM'],
                        ['pm', 'PM'],
                      ] as const
                    ).map(([value, label]) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="portion"
                          value={value}
                          defaultChecked={
                            (absence?.portion ?? 'full') === value
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset
                  className={styles.entryOptions}
                  disabled={absence?.status === 'cancelled'}
                >
                  <legend>Kind</legend>
                  <div className={styles.dayEntrySwitch}>
                    {(
                      [
                        ['true', 'Planned'],
                        ['false', 'Unplanned'],
                      ] as const
                    ).map(([value, label]) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="planned"
                          value={value}
                          defaultChecked={
                            String(absence?.planned ?? true) === value
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            </>
          ) : (
            <>
              <label>
                Date
                <span className={styles.dateControl}>
                  <input
                    type="date"
                    name="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    required
                  />
                  <KumikoIcon name="calendar" size={16} color="#67635C" />
                </span>
              </label>
              <div className={styles.entryOptions}>
                <label htmlFor={hoursId}>Hours</label>
                <CalendarHoursInput
                  id={hoursId}
                  name="hours"
                  value={hours}
                  change={setHours}
                  minimum={
                    overtime && overtime.durationMinutes < 60 ? undefined : 1
                  }
                />
                <small>Minimum 1 h, in 15-minute steps.</small>
              </div>
              <div className={styles.dayEntryHint} data-kind={overtimeKind}>
                <KumikoIcon name="info" size={16} />
                <span>
                  <strong>
                    {overtimeKind === 'actual' ? 'Actual' : 'Planned'}
                  </strong>
                  {overtimeKind === 'actual'
                    ? ' · a record only. Committed capacity stays the same.'
                    : ' · counts toward capacity.'}
                </span>
              </div>
              {overtime && overtime.durationMinutes < 60 && (
                <p className={styles.dayEntryHint}>
                  This entry is under 1 hour. You can edit its note. Any new
                  duration must be at least 1 hour.
                </p>
              )}
            </>
          )}
          <label>
            Note {mode === 'absence' && <small>Visible to everyone</small>}
            <textarea
              name="note"
              placeholder={
                editing || mode !== 'absence'
                  ? 'Optional'
                  : 'Optional, e.g. Back Wednesday afternoon'
              }
              defaultValue={absence?.note ?? overtime?.note ?? ''}
            />
          </label>
          {absence && (
            <p className={styles.dayEntryHint}>
              <KumikoIcon name="info" size={16} />
              Use Cancel leave if plans changed. The leave stays on record. Use
              Delete for an entry made by mistake.
            </p>
          )}
          {confirmDelete && (
            <p className={styles.dayEntryHint}>
              Permanently delete this entry?
            </p>
          )}
          <div className={styles.formActions}>
            {editing && (
              <div className={styles.entryHistoryActions}>
                {absence && (
                  <>
                    <button
                      className={styles.dialogDelete}
                      type="button"
                      disabled={busy}
                      onClick={(event) =>
                        void changeAbsence(
                          absence.status === 'active' ? 'cancelled' : 'active',
                          event.currentTarget.form,
                        )
                      }
                    >
                      {absence.status === 'active'
                        ? 'Cancel leave'
                        : 'Reactivate'}
                    </button>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <button
                  className={styles.entryHistory}
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (!confirmDelete) setConfirmDelete(true);
                    else if (await run(removePath, 'DELETE')) saved();
                  }}
                >
                  {confirmDelete ? 'Confirm delete' : 'Delete'}
                </button>
              </div>
            )}
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button
              className={styles.primary}
              disabled={
                busy || (mode === 'absence' && !editing && !absenceTypes.length)
              }
            >
              {editing
                ? 'Save'
                : mode === 'absence'
                  ? 'Add day off'
                  : 'Add overtime'}
            </button>
          </div>
        </form>
      )}
    </CalendarDialog>
  );
}
