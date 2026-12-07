import { useId, useRef, useState, type FormEvent } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import {
  CalendarDateSelect,
  CalendarDialog,
  useCalendarAction,
} from './CellEntryPopover';
import type { CalendarMutation, CalendarView } from './CalendarGrid';
import { formatCalendarDate } from './calendar-date';
import details from './calendar-details.module.css';
import styles from './calendar.module.css';

export function MilestoneModal({
  view,
  date,
  mutate,
  close,
}: {
  view: CalendarView;
  date?: string;
  mutate: CalendarMutation;
  close: () => void;
}) {
  const days = view.days.filter((day) => !day.isWeekend);
  const [selected, setSelected] = useState(date ?? days[0]?.date ?? '');
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const nameId = useId();
  const pendingRename = useRef<Promise<boolean> | undefined>(undefined);
  const savedNames = useRef(new Map<string, string>());
  const { busy, message, run } = useCalendarAction(mutate);
  const items = view.milestones.filter((item) => item.date === selected);
  const hasItems = items.length > 0;
  const submitting = busy && !renaming;
  const canAdd = Boolean(selected && name.trim()) && !submitting;

  const runAfterRename: CalendarMutation = async (...args) => {
    const saving = pendingRename.current;
    if (saving) await saving;
    return run(...args);
  };

  function rename(
    item: CalendarView['milestones'][number],
    input: HTMLInputElement,
  ) {
    const value = input.value.trim();
    const currentName = () => savedNames.current.get(item.id) ?? item.name;
    input.value = value || currentName();
    const previous = pendingRename.current;
    if (!value || (!previous && value === currentName())) return;

    setRenaming(true);
    const saving = (async () => {
      if (previous) await previous;
      if (value === currentName()) return true;
      const saved = await run(`milestones/${item.id}`, 'PATCH', {
        name: value,
      });
      if (saved) savedNames.current.set(item.id, value);
      return saved;
    })();
    pendingRename.current = saving;
    void saving.then(() => {
      if (pendingRename.current === saving) {
        pendingRename.current = undefined;
        setRenaming(false);
      }
    });
  }

  async function closeDialog() {
    const saving = pendingRename.current;
    if (!saving || (await saving)) close();
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      await runAfterRename('milestones', 'POST', {
        teamId: view.team.id,
        date: selected,
        name,
      })
    )
      setName('');
  }
  const dateField = date ? (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>Date</span>
      <div className={styles.fixedDate}>
        <span>{formatCalendarDate(date, true)}</span>
        <KumikoIcon name="calendar" size={16} color="#67635C" />
      </div>
    </div>
  ) : (
    <CalendarDateSelect date={selected} days={days} onChange={setSelected} />
  );

  return (
    <CalendarDialog
      title={hasItems ? 'Milestones' : 'Add milestone'}
      sprint={view}
      close={() => void closeDialog()}
    >
      {hasItems && dateField}
      {message && (
        <p role="alert" className={styles.banner}>
          {message}
        </p>
      )}
      {hasItems && (
        <div className={details.milestoneList}>
          <span className={styles.fieldLabel}>On this date</span>
          {items.map((item) => (
            <form
              key={item.id}
              className={`${styles.inlineEdit} ${details.inlineRow}`}
              onSubmit={(event) => {
                event.preventDefault();
                const field = event.currentTarget.elements.namedItem('name');
                if (field instanceof HTMLInputElement) field.blur();
              }}
            >
              <input
                aria-label="Milestone name"
                name="name"
                defaultValue={item.name}
                readOnly={submitting}
                onBlur={(event) => rename(item, event.currentTarget)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') rename(item, event.currentTarget);
                }}
              />
              <button
                type="button"
                disabled={submitting}
                className={`${styles.close} ${details.modalRemove}`}
                aria-label={`Delete milestone ${item.name}`}
                onClick={() =>
                  void runAfterRename(`milestones/${item.id}`, 'DELETE')
                }
              >
                <KumikoIcon name="close" size={14} />
              </button>
            </form>
          ))}
        </div>
      )}
      <form className={styles.form} onSubmit={add}>
        <div className={styles.field}>
          <label htmlFor={nameId}>{hasItems ? 'Add another' : 'Name'}</label>
          <div
            className={
              hasItems ? `${styles.inlineEdit} ${details.inlineRow}` : undefined
            }
          >
            <input
              id={nameId}
              aria-label={hasItems ? 'New milestone name' : undefined}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Release 27.3 code freeze"
              required
            />
            {hasItems && (
              <button
                className={`${styles.primary} ${details.inlineAdd}`}
                disabled={!canAdd}
              >
                Add
              </button>
            )}
          </div>
        </div>
        {!hasItems && dateField}
        <div className={styles.formActions}>
          <button
            type="button"
            className={hasItems ? styles.primary : undefined}
            onClick={() => void closeDialog()}
          >
            {hasItems ? 'Done' : 'Cancel'}
          </button>
          {!hasItems && (
            <button className={styles.primary} disabled={!canAdd}>
              Add milestone
            </button>
          )}
        </div>
      </form>
    </CalendarDialog>
  );
}
