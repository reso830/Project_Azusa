'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { getAnnualHolidays } from '@/application/calendar/holiday-management-service';
import { defaultLocations } from '@/domain/organization/default-locations';
import { KumikoIcon } from '@/ui/icons/KumikoIcon';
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
type EditorState = 'company' | Holiday;
export type HolidayRefreshTarget = 'all' | { id: string; name: string };
type LoadResult =
  | { year: number; revision: number; data: AnnualHolidays }
  | { year: number; revision: number; error: string };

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
  ['public', 'Public'],
  ['company', 'Company'],
  ['estimated', 'Not yet confirmed'],
  ['weekend', 'Weekend'],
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

function holidayKind(holiday: Holiday) {
  if (holiday.source === 'company') return 'company';
  if (holiday.source === 'manual' && !holiday.overridesLibraryKey)
    return 'manual';
  return 'public';
}

function AnnualGrid({
  data,
  locations,
  disabled,
  edit,
  restore,
}: {
  data: AnnualHolidays;
  locations: readonly Location[];
  disabled: boolean;
  edit: (holiday: Holiday) => void;
  restore: (id: string) => void;
}) {
  const heading = useId();
  const cells = new Map<string, Holiday[]>();
  for (const holiday of data.holidays) {
    const key = `${holiday.date.slice(5, 7)}:${holiday.locationId}`;
    const bucket = cells.get(key);
    if (bucket) bucket.push(holiday);
    else cells.set(key, [holiday]);
  }
  const suppressed = new Map<string, AnnualHolidays['suppressions']>();
  for (const suppression of data.suppressions) {
    const key = `${suppression.originalDate.slice(5, 7)}:${suppression.locationId}`;
    const bucket = suppressed.get(key);
    if (bucket) bucket.push(suppression);
    else suppressed.set(key, [suppression]);
  }
  return (
    <>
      {locations.length > 0 ? (
        <div
          className={styles.holidayScroll}
          role="region"
          aria-label="Annual holiday grid"
          tabIndex={0}
        >
          <table
            className={styles.holidayGrid}
            aria-label={`${data.year} holiday calendar`}
            style={{ minWidth: 92 + 168 * locations.length }}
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
                    <span
                      className={holidayStyles.weekdayCount}
                      title={`${location.holidayCount} holidays total`}
                    >
                      {location.weekdayHolidayCount}{' '}
                      {location.weekdayHolidayCount === 1
                        ? 'weekday'
                        : 'weekdays'}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((month, index) => {
                const monthKey = String(index + 1).padStart(2, '0');
                return (
                  <tr key={month}>
                    <th scope="row">{month}</th>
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
                              const libraryDate =
                                holiday.overridesLibraryKey?.slice(0, 10);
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
                                  <span id={`${labelId}-name`}>
                                    {label}
                                    {libraryDate &&
                                      libraryDate !== holiday.date && (
                                        <strong
                                          className={holidayStyles.moved}
                                          title="Moved from the library date"
                                          aria-hidden="true"
                                        >
                                          moved
                                        </strong>
                                      )}
                                  </span>{' '}
                                  <small
                                    id={`${labelId}-weekday`}
                                    className={styles.srOnly}
                                  >
                                    {day}
                                  </small>{' '}
                                  <span
                                    id={`${labelId}-location`}
                                    className={styles.srOnly}
                                  >
                                    in {location.code}
                                  </span>
                                </button>
                              );
                            })}
                          {suppressed
                            .get(`${monthKey}:${location.id}`)
                            ?.map(({ id, originalDate, originalName }) => (
                              <button
                                key={id}
                                className={`${styles.holidayChip} ${holidayStyles.suppressed}`}
                                type="button"
                                aria-label={`Restore ${originalName} in ${location.code}`}
                                disabled={disabled}
                                onClick={() => restore(id)}
                              >
                                <b>{Number(originalDate.slice(8, 10))}</b>
                                <span>
                                  <s>{originalName}</s>
                                  <small>Suppressed · Restore</small>
                                </span>
                              </button>
                            ))}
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
        <p className={styles.holidayEmpty}>No active Locations to show.</p>
      )}
    </>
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
  const location = locations.find(({ id }) => id === existing?.locationId);
  const libraryDate = existing?.overridesLibraryKey?.slice(0, 10);
  const [date, setDate] = useState(existing?.date ?? `${year}-01-01`);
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
          {existing && (
            <p className={styles.holidayEditorLocation}>
              {existing.source === 'company'
                ? 'Company holiday'
                : 'Public holiday'}
              {location && ` · ${location.code}`}
            </p>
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
                value={date}
                onChange={(event) => setDate(event.currentTarget.value)}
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
          {!existing && (
            <label>
              Location
              <select name="locationId" required>
                <option value="">Choose a location</option>
                {locations.map(({ id, name, code }) => (
                  <option key={id} value={id}>
                    {code} · {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {libraryDate && (
            <div className={holidayStyles.libraryDate}>
              <span>
                Library date: {displayDate.format(new Date(libraryDate))}
              </span>
              {libraryDate !== date && (
                <button type="button" onClick={() => setDate(libraryDate)}>
                  Reset to library date
                </button>
              )}
            </div>
          )}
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
            {existing ? 'Save holiday' : 'Add holiday'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function HolidayManagementView({
  year,
  onYearChange,
  externalRevision = 0,
  onMutated,
  refreshTarget,
  onRefreshTargetChange,
}: {
  year: number;
  onYearChange: (year: number) => void;
  externalRevision?: number;
  onMutated?: () => void;
  refreshTarget?: HolidayRefreshTarget;
  onRefreshTargetChange: (target?: HolidayRefreshTarget) => void;
}) {
  const [result, setResult] = useState<LoadResult>();
  const [localRevision, setRevision] = useState(0);
  const revision = localRevision + externalRevision;
  const [editor, setEditor] = useState<EditorState>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const refreshDialog = useRef<HTMLDialogElement>(null);
  const refreshHeading = useId();
  useEffect(() => {
    if (refreshTarget) refreshDialog.current?.showModal();
  }, [refreshTarget]);
  const matchedResult = result?.year === year ? result : undefined;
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
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      const query = new URLSearchParams({ year: String(year) });
      try {
        const data = await request<AnnualHolidays>(`?${query}`, {
          signal: abort.signal,
          cache: 'no-store',
        });
        if (!abort.signal.aborted) setResult({ year, revision, data });
      } catch (cause) {
        if (!abort.signal.aborted)
          setResult({
            year,
            revision,
            error: (cause as Error).message,
          });
      }
    }
    void load();
    return () => abort.abort();
  }, [year, revision]);

  function pickYear(next: number) {
    onYearChange(next);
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

  function refresh(target: HolidayRefreshTarget) {
    return mutate(async () => {
      const summary = await write<{
        refreshedLocationIds: string[];
        insertedLibraryCount: number;
        preservedOverrideCount: number;
        suppressedActiveCount: number;
      }>('/refresh', 'POST', {
        year,
        ...(target !== 'all' && { locationId: target.id }),
      });
      return `${year} public calendars refreshed for ${summary.refreshedLocationIds.length} locations. ${summary.insertedLibraryCount} public holidays loaded, ${summary.preservedOverrideCount} overrides preserved, ${summary.suppressedActiveCount} suppressions retained.`;
    });
  }

  return (
    <div className={styles.holidayManagement}>
      <section className={styles.holidayCard} aria-label="Holidays">
        <div className={holidayStyles.toolbar}>
          <h2>Holidays</h2>
          <div className={holidayStyles.year} role="group" aria-label="Year">
            <button
              type="button"
              aria-label="Previous year"
              disabled={year <= minimumYear || busy}
              onClick={() => pickYear(year - 1)}
            >
              <KumikoIcon name="chevron" size={14} />
            </button>
            <span aria-live="polite">{year}</span>
            <button
              type="button"
              aria-label="Next year"
              disabled={year >= maximumYear || busy}
              onClick={() => pickYear(year + 1)}
            >
              <KumikoIcon name="chevron" size={14} />
            </button>
          </div>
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
          <div className={holidayStyles.actions}>
            <button
              className={styles.holidayAction}
              type="button"
              aria-haspopup="dialog"
              disabled={!couldMutate}
              onClick={() => {
                setError('');
                onRefreshTargetChange('all');
              }}
            >
              <KumikoIcon name="refresh" size={15} />
              Refresh
            </button>
            <button
              className={styles.holidayAction}
              data-primary="true"
              type="button"
              aria-haspopup="dialog"
              disabled={!couldMutate || locations.length === 0}
              onClick={() => open('company')}
            >
              <KumikoIcon name="add" size={12} />
              Company holiday
            </button>
          </div>
        </div>
        {message && (
          <p className={styles.holidayStatus} role="status">
            {message}
          </p>
        )}
        {!editor && !refreshTarget && error && (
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
        {!data && !loadError && (
          <p className={styles.holidayEmpty} role="status">
            Loading {year} holidays…
          </p>
        )}
        {data && (
          <AnnualGrid
            data={data}
            locations={locations}
            disabled={!couldMutate}
            edit={open}
            restore={restore}
          />
        )}
      </section>
      {refreshTarget && (
        <dialog
          className={styles.holidayDialog}
          ref={refreshDialog}
          aria-labelledby={refreshHeading}
          onCancel={(event) => {
            if (busy) event.preventDefault();
          }}
          onClose={() => {
            onRefreshTargetChange(undefined);
            setError('');
          }}
        >
          <h2 id={refreshHeading}>
            {refreshTarget === 'all'
              ? 'Refresh all holidays?'
              : `Refresh ${refreshTarget.name} holidays?`}
          </h2>
          <p>
            Azusa will update {year} public holidays for{' '}
            {refreshTarget === 'all' ? 'every Location' : refreshTarget.name}.
            Company holidays you added stay as they are.
          </p>
          {error && (
            <p className={styles.holidayError} role="alert">
              {error}
            </p>
          )}
          <div className={styles.holidayDialogActions}>
            <button
              className={styles.holidayAction}
              type="button"
              disabled={busy}
              onClick={() => refreshDialog.current?.close()}
            >
              Cancel
            </button>
            <button
              className={styles.holidayAction}
              data-primary="true"
              type="button"
              disabled={busy}
              onClick={async () => {
                if (await refresh(refreshTarget))
                  refreshDialog.current?.close();
              }}
            >
              Refresh
            </button>
          </div>
        </dialog>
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
