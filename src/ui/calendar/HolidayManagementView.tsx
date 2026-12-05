'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { getAnnualHolidays } from '@/application/calendar/holiday-management-service';
import { defaultLocations } from '@/domain/organization/default-locations';
import { getHolidaySeedYears } from '@/domain/organization/holidays';
import styles from './calendar.module.css';
import holidayStyles from './holiday-management.module.css';

type AnnualResult = Awaited<ReturnType<typeof getAnnualHolidays>>;
type Location = Omit<AnnualResult['locations'][number], 'lastRefreshedAt'> & {
  lastRefreshedAt: string | null;
};
type AnnualHolidays = Omit<AnnualResult, 'locations'> & {
  locations: Location[];
};
type Holiday = AnnualHolidays['holidays'][number];
type Pi = { id: string; name: string; startDate: string; endDate: string };
type Train = { id: string; name: string; pis: readonly Pi[] };
type EditorState = 'company' | Holiday;
type LoadResult =
  | { trainId: string; year: number; revision: number; data: AnnualHolidays }
  | { trainId: string; year: number; revision: number; error: string };

const minimumYear = 2000;
const maximumYear = 2100;
const endpoint = '/api/calendar/holidays';
const monthName = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  timeZone: 'UTC',
});
const weekdayName = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  timeZone: 'UTC',
});
const displayDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
const months = Array.from({ length: 12 }, (_, month) =>
  monthName.format(new Date(Date.UTC(2026, month, 1))),
);
const seedOrder = new Map(
  defaultLocations.map(({ code }, index) => [code, index]),
);
const legend = [
  ['public', 'Public holiday'],
  ['company', 'Company holiday'],
  ['estimated', 'Date not yet confirmed'],
  ['weekend', 'Falls on a weekend'],
] as const;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${endpoint}${path}`, init);
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload === null) {
    throw new Error(
      payload?.error?.message ??
        'Could not complete the holiday calendar request.',
    );
  }
  return payload;
}

function write<T>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: object,
) {
  return request<T>(path, {
    method,
    ...(body && {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    }),
  });
}

function utcOffset(timeZone: string, year: number) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'shortOffset',
  });
  const offset = formatter
    .formatToParts(new Date(Date.UTC(year, 0, 1)))
    .find((part) => part.type === 'timeZoneName')?.value;
  return offset && offset !== 'GMT' ? offset.replace('GMT', 'UTC') : 'UTC+0';
}

function holidayKind(holiday: Holiday) {
  if (holiday.source === 'company') return 'company';
  if (holiday.source === 'manual' && !holiday.overridesLibraryKey)
    return 'manual';
  return 'public';
}

function LocationsOverview({
  locations,
  year,
  trainName,
}: {
  locations: readonly Location[];
  year: number;
  trainName: string;
}) {
  return (
    <section className={styles.holidayCard} aria-label="Locations">
      <div className={styles.holidayCardHeading}>
        <h2>Locations</h2>
        <span>
          {locations.length} in use across {trainName}
        </span>
      </div>
      {locations.length > 0 ? (
        <div
          className={styles.holidayScroll}
          role="region"
          aria-label="Locations table"
          tabIndex={0}
        >
          <table
            className={styles.holidayLocationsTable}
            aria-label="Read-only locations"
          >
            <thead>
              <tr>
                <th scope="col">Code</th>
                <th scope="col">Location</th>
                <th scope="col">Calendar source</th>
                <th scope="col">Time zone</th>
                <th scope="col">Members</th>
                <th scope="col">Weekday holidays</th>
                <th scope="col">Last refreshed</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((location) => (
                <tr key={location.id}>
                  <th scope="row">
                    <span className={styles.holidayLocationCode}>
                      {location.code}
                    </span>
                  </th>
                  <td className={styles.holidayLocationName}>
                    {location.name}
                  </td>
                  <td className={styles.holidayLocationSource}>
                    {location.calendarSource}
                  </td>
                  <td
                    className={styles.holidayLocationOffset}
                    title={location.timeZone}
                  >
                    {utcOffset(location.timeZone, year)}
                  </td>
                  <td>{location.memberCount}</td>
                  <td>
                    <b>
                      {location.weekdayHolidayCount} of {location.holidayCount}
                    </b>
                  </td>
                  <td className={styles.holidayLocationRefresh}>
                    {location.lastRefreshedAt
                      ? displayDate.format(new Date(location.lastRefreshedAt))
                      : 'Never'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.holidayEmpty}>
          No locations in use by {trainName}.
        </p>
      )}
    </section>
  );
}

function AnnualGrid({
  data,
  locations,
  pis,
  today,
  disabled,
  edit,
}: {
  data: AnnualHolidays;
  locations: readonly Location[];
  pis: readonly Pi[];
  today: string;
  disabled: boolean;
  edit: (holiday: Holiday) => void;
}) {
  const heading = useId();
  const cells = new Map<string, Holiday[]>();
  for (const holiday of data.holidays) {
    const key = `${holiday.date.slice(5, 7)}:${holiday.locationId}`;
    const bucket = cells.get(key);
    if (bucket) bucket.push(holiday);
    else cells.set(key, [holiday]);
  }
  return (
    <section className={styles.holidayCard} aria-labelledby={heading}>
      <div className={styles.holidayCardHeading}>
        <h2 id={heading}>{data.year} holiday calendar</h2>
        <span>
          All locations · {data.totalCount}{' '}
          {data.totalCount === 1 ? 'holiday' : 'holidays'}
        </span>
        <ul className={styles.holidayLegend} aria-label="Holiday legend">
          {legend.map(([kind, label]) => (
            <li key={kind}>
              <span
                className={styles.holidaySwatch}
                data-kind={kind}
                aria-hidden="true"
              />
              {label}
            </li>
          ))}
        </ul>
      </div>
      {locations.length > 0 ? (
        <div
          className={styles.holidayScroll}
          role="region"
          aria-label="Annual holiday grid"
          tabIndex={0}
        >
          <table
            className={styles.holidayGrid}
            aria-labelledby={heading}
            style={{ minWidth: Math.max(700, 96 + 160 * locations.length) }}
          >
            <colgroup>
              <col className={styles.holidayMonthColumn} />
              <col span={locations.length} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Month</th>
                {locations.map((location) => (
                  <th scope="col" key={location.id} aria-label={location.name}>
                    <span className={styles.holidayLocationCode}>
                      {location.code}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((month, index) => {
                const monthKey = String(index + 1).padStart(2, '0');
                const datePrefix = `${data.year}-${monthKey}`;
                const overlappingPis = pis.filter(
                  (pi) =>
                    pi.startDate.slice(0, 7) <= datePrefix &&
                    pi.endDate.slice(0, 7) >= datePrefix,
                );
                return (
                  <tr key={month}>
                    <th scope="row">
                      <div className={holidayStyles.month}>
                        {month}
                        {overlappingPis.map((pi) => {
                          const current =
                            pi.startDate <= today && today <= pi.endDate;
                          return (
                            <span
                              className={holidayStyles.piTag}
                              data-current={current}
                              key={pi.id}
                            >
                              {pi.name}
                              {current ? ' · now' : ''}
                            </span>
                          );
                        })}
                      </div>
                    </th>
                    {locations.map((location) => (
                      <td key={location.id}>
                        <div className={styles.holidayCell}>
                          {cells
                            .get(`${monthKey}:${location.id}`)
                            ?.map((holiday) => {
                              const day = weekdayName.format(
                                new Date(holiday.date),
                              );
                              const label = `${holiday.name}${holiday.confirmed ? '' : ' (est.)'}`;
                              const labelId = `${heading}-${holiday.id}`;
                              return (
                                <button
                                  className={styles.holidayChip}
                                  key={holiday.id}
                                  type="button"
                                  aria-labelledby={`${labelId}-action ${labelId}-day ${labelId}-name ${labelId}-weekday ${labelId}-location`}
                                  aria-haspopup="dialog"
                                  data-kind={holidayKind(holiday)}
                                  data-estimated={!holiday.confirmed}
                                  data-weekend={day === 'Sat' || day === 'Sun'}
                                  disabled={disabled}
                                  onClick={() => edit(holiday)}
                                >
                                  <span
                                    id={`${labelId}-action`}
                                    className={styles.srOnly}
                                  >
                                    Edit
                                  </span>{' '}
                                  <b id={`${labelId}-day`}>
                                    {Number(holiday.date.slice(8, 10))}
                                  </b>{' '}
                                  <span id={`${labelId}-name`}>{label}</span>{' '}
                                  <small id={`${labelId}-weekday`}>{day}</small>{' '}
                                  <span
                                    id={`${labelId}-location`}
                                    className={styles.srOnly}
                                  >
                                    in {location.code}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.holidayEmpty}>
          Assign a Location to an ART member in{' '}
          <Link href="/settings/organization/arts-and-teams">
            Settings → ARTs and teams
          </Link>{' '}
          to manage its holidays.
        </p>
      )}
    </section>
  );
}

function HolidayEditor({
  record,
  locations,
  year,
  busy,
  error,
  close,
  clearError,
  save,
  remove,
}: {
  record: EditorState;
  locations: readonly Location[];
  year: number;
  busy: boolean;
  error: string;
  close: () => void;
  clearError: () => void;
  save: (fields: FormData) => Promise<boolean>;
  remove: (record: Holiday, suppressLibrary: boolean) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const removalTrigger = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const existing = record === 'company' ? undefined : record;
  const [removal, setRemoval] = useState<'revert' | 'remove'>();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (removal) back.current?.focus();
    else removalTrigger.current?.focus();
  }, [removal]);

  function confirmRemoval(
    next?: 'revert' | 'remove',
    trigger?: HTMLButtonElement,
  ) {
    if (trigger) removalTrigger.current = trigger;
    clearError();
    setRemoval(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await save(new FormData(event.currentTarget))) dialog.current?.close();
  }

  return (
    <dialog
      className={styles.holidayDialog}
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={close}
    >
      <h2 id={heading}>{existing ? 'Edit holiday' : 'Company holiday'}</h2>
      {existing?.source === 'library' && (
        <p>
          Saving creates a manual override that is preserved when public
          calendars are refreshed.
        </p>
      )}
      {removal && existing && (
        <>
          <p>
            {removal === 'revert'
              ? 'Remove this manual override and revert to the public holiday?'
              : existing.source === 'library' || existing.overridesLibraryKey
                ? 'Remove this holiday and keep it suppressed after public calendars are refreshed?'
                : 'Remove this holiday?'}
          </p>
          {error && (
            <p className={styles.holidayError} role="alert">
              {error}
            </p>
          )}
          <div className={styles.holidayDialogActions}>
            <button
              className={styles.holidayAction}
              ref={back}
              type="button"
              disabled={busy}
              onClick={() => confirmRemoval()}
            >
              Back
            </button>
            <button
              className={styles.holidayAction}
              data-primary="true"
              type="button"
              disabled={busy}
              onClick={async () => {
                if (await remove(existing, removal === 'remove'))
                  dialog.current?.close();
              }}
            >
              {removal === 'revert' ? 'Confirm revert' : 'Confirm removal'}
            </button>
          </div>
        </>
      )}
      <form hidden={Boolean(removal)} onSubmit={submit}>
        <fieldset className={styles.holidayFields} disabled={busy}>
          {existing ? (
            <p className={styles.holidayEditorLocation}>
              {locations.find(({ id }) => id === existing.locationId)?.name}
            </p>
          ) : (
            <label>
              Location
              <select name="locationId" required>
                <option value="">Choose a location</option>
                {locations.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Name
            <input name="name" required defaultValue={existing?.name} />
          </label>
          <div className={styles.holidayDateFields}>
            <label>
              Date
              <input
                type="date"
                name="date"
                required
                min="2000-01-01"
                max="2100-12-31"
                defaultValue={existing?.date ?? `${year}-01-01`}
              />
            </label>
            <label>
              Portion
              <select name="portion" defaultValue={existing?.portion ?? 'full'}>
                <option value="full">Full day</option>
                <option value="half">Half day</option>
              </select>
            </label>
          </div>
          <label className={styles.holidayCheckbox}>
            <input
              name="confirmed"
              type="checkbox"
              defaultChecked={existing?.confirmed ?? true}
            />{' '}
            Date confirmed
          </label>
        </fieldset>
        {!removal && error && (
          <p className={styles.holidayError} role="alert">
            {error}
          </p>
        )}
        <div className={styles.holidayDialogActions}>
          {existing && (
            <div className={styles.holidayRemoval}>
              {existing.overridesLibraryKey && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={(event) =>
                    confirmRemoval('revert', event.currentTarget)
                  }
                >
                  Revert to public holiday
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={(event) =>
                  confirmRemoval('remove', event.currentTarget)
                }
              >
                {existing.overridesLibraryKey
                  ? 'Remove holiday completely'
                  : 'Remove holiday'}
              </button>
            </div>
          )}
          <button
            className={styles.holidayAction}
            type="button"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            className={styles.holidayAction}
            data-primary="true"
            type="submit"
            disabled={busy}
          >
            Save holiday
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function HolidayManagementView({
  today,
  defaultTrainId,
  trains,
  contextLoading,
  contextUnavailable,
  embedded = false,
  externalRevision = 0,
  onMutated,
}: {
  today: string;
  defaultTrainId?: string;
  trains: readonly Train[];
  contextLoading: boolean;
  contextUnavailable: boolean;
  embedded?: boolean;
  externalRevision?: number;
  onMutated?: () => void;
}) {
  const referenceYear = Number(today.slice(0, 4));
  const [pickedTrainId, setPickedTrainId] = useState<string>();
  const [year, setYear] = useState(referenceYear);
  const [result, setResult] = useState<LoadResult>();
  const [localRevision, setRevision] = useState(0);
  const revision = localRevision + externalRevision;
  const [editor, setEditor] = useState<EditorState>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const train =
    trains.find(({ id }) => id === pickedTrainId) ??
    trains.find(({ id }) => id === defaultTrainId);
  const trainId = train?.id;
  const matchedResult =
    result?.year === year && result.trainId === trainId ? result : undefined;
  const data =
    matchedResult && 'data' in matchedResult ? matchedResult.data : undefined;
  const loadError =
    matchedResult && 'error' in matchedResult ? matchedResult.error : '';
  const couldMutate = Boolean(
    data && matchedResult?.revision === revision && !busy,
  );
  const locations = (data?.locations ?? []).toSorted(
    (left, right) =>
      (seedOrder.get(left.code) ?? seedOrder.size) -
        (seedOrder.get(right.code) ?? seedOrder.size) ||
      left.code.localeCompare(right.code),
  );
  const quickPicks = [
    ...new Set([
      ...getHolidaySeedYears(referenceYear),
      ...locations.flatMap(({ seededYears }) => seededYears),
      year,
    ]),
  ]
    .filter((pick) => pick >= minimumYear && pick <= maximumYear)
    .sort((a, b) => a - b);

  useEffect(() => {
    if (!trainId) return;
    const abort = new AbortController();
    async function load(trainId: string) {
      const query = new URLSearchParams({ year: String(year), trainId });
      try {
        const data = await request<AnnualHolidays>(`?${query}`, {
          signal: abort.signal,
          cache: 'no-store',
        });
        if (!abort.signal.aborted) setResult({ trainId, year, revision, data });
      } catch (cause) {
        if (!abort.signal.aborted)
          setResult({
            trainId,
            year,
            revision,
            error: (cause as Error).message,
          });
      }
    }
    void load(trainId);
    return () => abort.abort();
  }, [trainId, year, revision]);

  function pickYear(next: number) {
    setYear(next);
    setMessage('');
    setError('');
  }

  function open(record: EditorState) {
    setMessage('');
    setError('');
    setEditor(record);
  }

  async function mutate(operation: () => Promise<string>) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setMessage(await operation());
      setRevision((value) => value + 1);
      onMutated?.();
      return true;
    } catch (cause) {
      setError((cause as Error).message);
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function save(fields: FormData) {
    const changes = {
      name: String(fields.get('name')).trim(),
      date: fields.get('date'),
      portion: fields.get('portion'),
      confirmed: fields.has('confirmed'),
    };
    return mutate(async () => {
      if (!changes.name) throw new Error('Enter a holiday name.');
      if (editor && editor !== 'company') {
        await write(`/${editor.id}`, 'PATCH', changes);
        return editor.source === 'library'
          ? 'Manual holiday override saved.'
          : 'Holiday saved.';
      }
      await write('', 'POST', {
        ...changes,
        locationId: fields.get('locationId'),
        source: 'company',
      });
      return 'Company holiday added.';
    });
  }

  function remove(record: Holiday, suppressLibrary: boolean) {
    return mutate(async () => {
      const query =
        record.overridesLibraryKey && suppressLibrary
          ? '?suppressLibrary=true'
          : '';
      const removed = await write<{
        revertedToLibrary: boolean;
        suppressedLibraryHoliday: boolean;
      }>(`/${record.id}${query}`, 'DELETE');
      if (removed.revertedToLibrary) return 'Manual holiday override removed.';
      if (removed.suppressedLibraryHoliday) return 'Public holiday suppressed.';
      return 'Holiday removed.';
    });
  }

  function restore(id: string) {
    return mutate(async () => {
      const restored = await write<{
        effectiveReason:
          'library_row_missing' | 'overridden_by_company_or_manual' | null;
      }>(`/suppressions/${id}`, 'DELETE');
      if (restored.effectiveReason === 'library_row_missing')
        return 'Suppression cleared. This holiday is no longer generated for its location.';
      if (restored.effectiveReason === 'overridden_by_company_or_manual')
        return 'Suppression cleared. An override still takes precedence.';
      return 'Public holiday restored.';
    });
  }

  function refresh() {
    return mutate(async () => {
      const summary = await write<{
        refreshedLocationIds: string[];
        insertedLibraryCount: number;
        preservedOverrideCount: number;
        suppressedActiveCount: number;
      }>('/refresh', 'POST', { year });
      return `${year} public calendars refreshed for ${summary.refreshedLocationIds.length} locations. ${summary.insertedLibraryCount} public holidays loaded, ${summary.preservedOverrideCount} overrides preserved, ${summary.suppressedActiveCount} suppressions retained.`;
    });
  }

  return (
    <div className={styles.holidayManagement}>
      <div className={styles.holidayToolbar}>
        {!embedded && <h1>Locations and holidays</h1>}
        <div className={styles.holidayToolbarActions}>
          <label className={holidayStyles.trainSelector}>
            <span>ART</span>
            <select
              value={trainId ?? ''}
              disabled={!train || busy}
              onChange={(event) => {
                setPickedTrainId(event.currentTarget.value);
                setMessage('');
                setError('');
              }}
            >
              {!train && (
                <option value="">
                  {contextLoading ? 'Loading…' : 'No ART available'}
                </option>
              )}
              {trains.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </label>
          <div className={styles.holidayYear} role="group" aria-label="Year">
            <button
              type="button"
              aria-label="Previous year"
              disabled={year <= minimumYear || busy}
              onClick={() => pickYear(year - 1)}
            >
              ‹
            </button>
            {quickPicks.map((pick) => (
              <button
                type="button"
                key={pick}
                aria-pressed={year === pick}
                disabled={busy}
                onClick={() => pickYear(pick)}
              >
                {pick}
              </button>
            ))}
            <button
              type="button"
              aria-label="Next year"
              disabled={year >= maximumYear || busy}
              onClick={() => pickYear(year + 1)}
            >
              ›
            </button>
          </div>
          <button
            className={styles.holidayAction}
            type="button"
            disabled={!couldMutate || locations.length === 0}
            onClick={refresh}
          >
            <svg
              aria-hidden="true"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <path d="M18.93 8 18.93 16 12 20 5.07 16 5.07 8 8.54 6" />
              <path
                d="M9.58 9.09 11.86 4.08 6.38 3.55Z"
                fill="currentColor"
                stroke="none"
              />
            </svg>
            Refresh from public calendars
          </button>
          <button
            className={styles.holidayAction}
            data-primary="true"
            type="button"
            aria-haspopup="dialog"
            disabled={!couldMutate || locations.length === 0}
            onClick={() => open('company')}
          >
            + Company holiday
          </button>
        </div>
      </div>

      {message && (
        <p className={styles.holidayStatus} role="status">
          {message}
        </p>
      )}
      {!editor && error && (
        <p className={styles.holidayError} role="alert">
          {error}
        </p>
      )}
      {loadError && (
        <div className={styles.holidayError} role="alert">
          <p>{loadError}</p>
          <button
            className={styles.holidayAction}
            type="button"
            onClick={() => {
              setResult(undefined);
              setRevision((value) => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
      {contextUnavailable && !train && (
        <p className={styles.holidayError} role="alert">
          Could not load ARTs.
        </p>
      )}
      {!data && !loadError && (train || contextLoading) && (
        <p className={styles.holidayEmpty} role="status">
          Loading {year} holidays…
        </p>
      )}
      {data && train && (
        <>
          {!embedded && (
            <LocationsOverview
              locations={locations}
              year={data.year}
              trainName={train.name}
            />
          )}
          <AnnualGrid
            data={data}
            locations={locations}
            pis={train.pis}
            today={today}
            disabled={!couldMutate}
            edit={open}
          />
          <details className={styles.holidayCard}>
            <summary className={styles.holidaySuppressionHeading}>
              Suppressed public holidays{' '}
              <span>({data.suppressions.length})</span>
            </summary>
            {data.suppressions.length > 0 ? (
              <ul className={styles.holidaySuppressions}>
                {data.suppressions.map(
                  ({ id, locationId, originalDate, originalName }) => (
                    <li key={id}>
                      <span>
                        <b>{originalName}</b>
                        <span>
                          {' '}
                          ·{' '}
                          {
                            locations.find(
                              (location) => location.id === locationId,
                            )?.name
                          }{' '}
                          · {displayDate.format(new Date(originalDate))}
                        </span>
                      </span>
                      <button
                        className={styles.holidayAction}
                        type="button"
                        aria-label={`Restore ${originalName}`}
                        disabled={!couldMutate}
                        onClick={() => restore(id)}
                      >
                        Restore
                      </button>
                    </li>
                  ),
                )}
              </ul>
            ) : (
              <p className={styles.holidayEmpty}>
                No suppressed public holidays in {year}.
              </p>
            )}
          </details>
        </>
      )}
      {editor && (
        <HolidayEditor
          record={editor}
          locations={locations}
          year={year}
          busy={busy}
          error={error}
          close={() => {
            setEditor(undefined);
            setError('');
          }}
          clearError={() => setError('')}
          save={save}
          remove={remove}
        />
      )}
    </div>
  );
}
