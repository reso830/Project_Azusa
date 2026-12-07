import Link from 'next/link';
import {
  useId,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import { isWeekday } from '../../domain/organization/cadence';
import {
  CalendarDateSelect,
  CalendarDialog,
  CalendarHoursInput,
  useCalendarAction,
} from './CellEntryPopover';
import {
  markerInk,
  type CalendarMutation,
  type CalendarView,
} from './CalendarGrid';
import { formatCalendarDate } from './calendar-date';
import details from './calendar-details.module.css';
import styles from './calendar.module.css';

type Ceremony = CalendarView['ceremonies'][number];
type Meeting = CalendarView['meetings'][number];

function formatDevDaysLost(days: number) {
  const rounded = Math.round(days * 100) / 100;
  return rounded === 0 ? '0' : `−${rounded}`;
}
type Editor =
  { kind: 'ceremony'; row?: Ceremony } | { kind: 'meeting'; row?: Meeting };

function CalendarCard({
  title,
  label,
  action,
  headers,
  columnWidths,
  children,
}: {
  title: string;
  label?: string;
  action?: ReactNode;
  headers: string[];
  columnWidths: (number | undefined)[];
  children: ReactNode;
}) {
  return (
    <section
      className={`${styles.tableCard} ${details.card}`}
      aria-label={label ?? title}
    >
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      <table>
        <colgroup>
          {columnWidths.map((width, index) => (
            <col key={index} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {headers.map((name, index) => (
              <th
                scope="col"
                key={index}
                className={
                  name === 'Dev days' || name === 'Duration'
                    ? details.numericHeading
                    : undefined
                }
              >
                {name || <span className={styles.srOnly}>Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </section>
  );
}

const formatDuration = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;

function DateMark({
  date,
  color,
  withWeekday,
}: {
  date: string;
  color: string;
  withWeekday?: boolean;
}) {
  return (
    <strong className={styles.dateMark}>
      <span aria-hidden="true" style={{ background: color }} />
      {date ? formatCalendarDate(date, withWeekday) : 'Daily'}
    </strong>
  );
}

function Empty({
  columns,
  children,
}: {
  columns: number;
  children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={columns}>
        <em>{children}</em>
      </td>
    </tr>
  );
}

function EventEditor({
  editor,
  view,
  mutate,
  close,
}: {
  editor: Editor;
  view: CalendarView;
  mutate: CalendarMutation;
  close: () => void;
}) {
  const { kind, row } = editor;
  const durationId = useId();
  const [daily, setDaily] = useState(
    editor.kind === 'ceremony' && Boolean(editor.row?.isRecurringDaily),
  );
  const [whole, setWhole] = useState(
    editor.kind === 'meeting' ? (editor.row?.wholeTeam ?? true) : false,
  );
  const [duration, setDuration] = useState(() =>
    ((row?.durationMinutes ?? 15) / 60).toFixed(2),
  );
  const [date, setDate] = useState(
    row?.date ?? view.days.find((item) => !item.isWeekend)?.date ?? '',
  );
  const { busy, message, run } = useCalendarAction(mutate);
  const path = kind === 'ceremony' ? 'ceremonies' : 'meetings';
  const weekdays = view.days.filter((item) => !item.isWeekend);
  const attendees = view.members.filter(({ dailyCells }) =>
    dailyCells.some((cell) => cell.date === date && cell.assigned),
  );
  const currentAttendees =
    editor.kind === 'meeting'
      ? (editor.row?.attendees.map(({ memberId }) => memberId) ?? [])
      : [];
  const [picked, setPicked] = useState(currentAttendees);
  const attendeeMemberIds = attendees
    .filter(({ memberId }) => picked.includes(memberId))
    .map(({ memberId }) => memberId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind === 'meeting' && !whole && attendeeMemberIds.length === 0) return;
    const fields = new FormData(event.currentTarget);
    const common = {
      name: String(fields.get('name') ?? ''),
      durationMinutes: Number(fields.get('duration')) * 60,
    };
    const values =
      kind === 'ceremony'
        ? row
          ? { ...common, ...(!daily && { date }) }
          : {
              ...common,
              teamId: view.team.id,
              iterationId: view.iteration.iterationId,
              isRecurringDaily: daily,
              date: daily ? null : date,
            }
        : {
            ...common,
            date,
            wholeTeam: whole,
            attendeeMemberIds: whole ? [] : attendeeMemberIds,
            ...(!row && { teamId: view.team.id }),
          };
    if (
      await run(
        row ? `${path}/${row.id}` : path,
        row ? 'PATCH' : 'POST',
        values,
      )
    )
      close();
  }
  return (
    <CalendarDialog
      title={`${row ? 'Edit' : 'Add'} ${kind}`}
      sprint={view}
      close={close}
    >
      {message && (
        <p className={styles.banner} role="alert">
          {message}
        </p>
      )}
      <form className={styles.form} onSubmit={submit}>
        <label>
          {kind === 'meeting' ? 'Title' : 'Name'}
          <input name="name" defaultValue={row?.name} required />
        </label>
        {kind === 'ceremony' && (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={daily}
              disabled={Boolean(row)}
              onChange={(event) => {
                const recurring = event.target.checked;
                setDaily(recurring);
                const minutes = recurring
                  ? view.team.dailyStandupMinutes || 15
                  : 15;
                setDuration((minutes / 60).toFixed(2));
              }}
            />
            Daily stand-up
          </label>
        )}
        {!daily && (
          <CalendarDateSelect
            date={date}
            days={weekdays}
            onChange={(value) => {
              setDate(value);
              setPicked(currentAttendees);
            }}
          />
        )}
        <div className={styles.entryOptions}>
          <label htmlFor={durationId}>Duration</label>
          <CalendarHoursInput
            id={durationId}
            name="duration"
            value={duration}
            change={setDuration}
            minimum={0.25}
          />
        </div>
        {kind === 'meeting' && (
          <fieldset className={styles.entryOptions}>
            <legend>Attendees</legend>
            <div className={styles.dayEntrySwitch}>
              {(
                [
                  ['Whole team', true],
                  ['Pick people', false],
                ] as const
              ).map(([label, option]) => (
                <label key={label}>
                  <input
                    type="radio"
                    name="attendeeMode"
                    checked={whole === option}
                    onChange={() => {
                      setWhole(option);
                      setPicked(currentAttendees);
                    }}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {!whole && (
              <div className={details.attendeeChoices}>
                {attendees.map(
                  ({ memberId, fullName, initials, avatarColor }) => (
                    <button
                      type="button"
                      key={memberId}
                      aria-label={fullName}
                      aria-pressed={picked.includes(memberId)}
                      onClick={() =>
                        setPicked((previous) =>
                          previous.includes(memberId)
                            ? previous.filter((id) => id !== memberId)
                            : [...previous, memberId],
                        )
                      }
                    >
                      <span
                        className={styles.dayEntryAvatar}
                        style={{ backgroundColor: avatarColor ?? '#5F6F86' }}
                        aria-hidden="true"
                      >
                        {initials}
                      </span>
                      {fullName.split(/\s+/)[0]}
                    </button>
                  ),
                )}
              </div>
            )}
          </fieldset>
        )}
        <div className={styles.formActions}>
          {row && (
            <button
              type="button"
              className={styles.dialogDelete}
              disabled={busy}
              onClick={async () => {
                if (await run(`${path}/${row.id}`, 'DELETE')) close();
              }}
            >
              Delete
            </button>
          )}
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            className={styles.primary}
            disabled={
              busy ||
              (kind === 'meeting' && !whole && attendeeMemberIds.length === 0)
            }
          >
            {row ? 'Save' : `Add ${kind}`}
          </button>
        </div>
      </form>
    </CalendarDialog>
  );
}

export function CalendarTables({
  view,
  mutate,
  openMilestone,
}: {
  view: CalendarView;
  mutate: CalendarMutation;
  openMilestone: (date?: string) => void;
}) {
  const [editor, setEditor] = useState<Editor>();
  const { busy, message, run } = useCalendarAction(mutate);
  const editable = !view.readOnly;
  const sprintHolidays = view.holidays.filter(
    ({ locationId, date }) =>
      isWeekday(date) &&
      view.members.some(
        ({ location, dailyCells }) =>
          location.id === locationId &&
          dailyCells.some((cell) => cell.date === date && cell.assigned),
      ),
  );
  const actions = (
    kind: 'ceremonies' | 'meetings',
    row: Ceremony | Meeting,
    open: () => void,
  ) =>
    editable && (
      <div className={styles.tableActions}>
        <button
          type="button"
          disabled={busy}
          onClick={open}
          aria-label={`Edit ${row.name}`}
        >
          Edit
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(`${kind}/${row.id}`, 'DELETE')}
          aria-label={`Remove ${row.name}`}
        >
          ×
        </button>
      </div>
    );
  return (
    <>
      {message && (
        <p className={styles.banner} role="alert">
          {message}
        </p>
      )}
      <div className={styles.tables}>
        <CalendarCard
          title="Holidays"
          label="Holidays in this sprint"
          headers={['Date', 'Holiday', 'Loc.', 'Dev days']}
          columnWidths={[88, undefined, 54, 64]}
          action={
            <Link href="/settings/organization/locations-and-holidays">
              Manage holidays ›
            </Link>
          }
        >
          {sprintHolidays.length ? (
            sprintHolidays.map((row) => (
              <tr key={row.id}>
                <td>
                  <DateMark date={row.date} color="#C5E0B4" withWeekday />
                </td>
                <td>
                  {row.name}{' '}
                  {!row.confirmed && (
                    <span className={styles.estimated}>est.</span>
                  )}
                </td>
                <td>
                  <span className={styles.loc}>{row.locationCode}</span>
                </td>
                <td className={`${styles.numeric} ${details.numericValue}`}>
                  {formatDevDaysLost(row.devDaysLost)}
                </td>
              </tr>
            ))
          ) : (
            <Empty columns={4}>No holidays in this Sprint.</Empty>
          )}
        </CalendarCard>
        <CalendarCard
          title="Milestones"
          label="Milestones in this sprint"
          headers={['Date', 'Milestone', ...(editable ? [''] : [])]}
          columnWidths={editable ? [88, undefined, 28] : [88, undefined]}
          action={
            editable && <button onClick={() => openMilestone()}>+ Add</button>
          }
        >
          {view.milestones.length ? (
            view.milestones.map((row) => (
              <tr key={row.id}>
                <td>
                  <DateMark date={row.date} color="#D00000" />
                </td>
                <td>{row.name}</td>
                {editable && (
                  <td>
                    <button
                      type="button"
                      disabled={busy}
                      className={`${styles.remove} ${details.removeMilestone}`}
                      aria-label={`Remove milestone ${row.name}`}
                      onClick={() => void run(`milestones/${row.id}`, 'DELETE')}
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            ))
          ) : (
            <Empty columns={editable ? 3 : 2}>
              None this sprint.{' '}
              {editable && 'Click a date in the calendar to add one.'}
            </Empty>
          )}
        </CalendarCard>
        <CalendarCard
          title="Scrum ceremonies"
          headers={['Date', 'Ceremony', 'Duration', ...(editable ? [''] : [])]}
          columnWidths={
            editable ? [88, undefined, 72, 62] : [88, undefined, 72]
          }
          action={
            editable && (
              <button onClick={() => setEditor({ kind: 'ceremony' })}>
                + Add
              </button>
            )
          }
        >
          {view.ceremonies.length ? (
            [...view.ceremonies]
              .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
              .map((row) => (
                <tr key={row.id}>
                  <td>
                    <DateMark date={row.date ?? ''} color="#F8CBAD" />
                  </td>
                  <td>{row.name}</td>
                  <td className={`${styles.numeric} ${details.numericValue}`}>
                    {formatDuration(row.durationMinutes)}
                  </td>
                  {editable && (
                    <td>
                      {actions('ceremonies', row, () =>
                        setEditor({ kind: 'ceremony', row }),
                      )}
                    </td>
                  )}
                </tr>
              ))
          ) : (
            <Empty columns={editable ? 4 : 3}>
              No ceremonies in this Sprint.
            </Empty>
          )}
        </CalendarCard>
        <CalendarCard
          title="Meetings"
          headers={[
            'Date',
            'Meeting',
            'Who',
            'Duration',
            ...(editable ? [''] : []),
          ]}
          columnWidths={
            editable ? [80, undefined, 92, 60, 62] : [80, undefined, 92, 60]
          }
          action={
            editable && (
              <button onClick={() => setEditor({ kind: 'meeting' })}>
                + Add
              </button>
            )
          }
        >
          {view.meetings.length ? (
            view.meetings.map((row) => (
              <tr key={row.id}>
                <td>
                  <DateMark date={row.date} color="#BDD7EE" />
                </td>
                <td>{row.name}</td>
                <td>
                  {row.wholeTeam ? (
                    <span className={details.wholeTeam}>Whole team</span>
                  ) : (
                    <span
                      role="img"
                      aria-label={
                        row.attendees
                          .map(({ fullName }) => fullName)
                          .join(', ') || 'No attendees'
                      }
                      className={`${styles.avatars} ${details.attendees}`}
                    >
                      {row.attendees.map((person) => {
                        const color = person.avatarColor ?? '#5F6F86';
                        return (
                          <span
                            key={person.memberId}
                            aria-hidden="true"
                            title={person.fullName}
                            style={
                              {
                                '--marker': color,
                                '--marker-ink': markerInk(color),
                              } as CSSProperties
                            }
                          >
                            {person.initials}
                          </span>
                        );
                      })}
                    </span>
                  )}
                </td>
                <td className={`${styles.numeric} ${details.numericValue}`}>
                  {formatDuration(row.durationMinutes)}
                </td>
                {editable && (
                  <td>
                    {actions('meetings', row, () =>
                      setEditor({ kind: 'meeting', row }),
                    )}
                  </td>
                )}
              </tr>
            ))
          ) : (
            <Empty columns={editable ? 5 : 4}>
              No meetings in this Sprint.
            </Empty>
          )}
        </CalendarCard>
      </div>
      {editable && editor && (
        <EventEditor
          view={view}
          editor={editor}
          mutate={mutate}
          close={() => setEditor(undefined)}
        />
      )}
    </>
  );
}
