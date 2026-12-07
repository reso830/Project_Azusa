'use client';

import { useId, useState } from 'react';
import { defaultLocations } from '@/domain/organization/default-locations';
import {
  AddButton,
  ArchiveToggle,
  Editor,
  Field,
  RecordActions,
  RowsState,
  displayStatus,
  useRows,
  useWrites,
  type PanelProps,
  type RecordState,
} from './controls';
import styles from './organization.module.css';

type Location = RecordState & {
  code: string;
  countryCode: string;
  subdivisionCode: string | null;
  timeZone: string;
  calendarSource: string;
  lastRefreshedAt: string | null;
  memberCount: number;
  holidayCount: number;
};
type Holiday = {
  id: string;
  name: string;
  date: string;
  portion: string;
  source: string;
  confirmed: boolean;
  effective: boolean;
};

const refreshedDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const seedOrder = defaultLocations.map(({ code }) => code);
const timeZones = Intl.supportedValuesOf('timeZone');
const regions = [
  ...new Set(defaultLocations.map(({ countryCode }) => countryCode)),
];
const regionNames = new Intl.DisplayNames('en', { type: 'region' });

function locationOrder(code: string) {
  const index = seedOrder.indexOf(code);
  return index === -1 ? seedOrder.length : index;
}

function utcOffset(timeZone: string) {
  const offset = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'shortOffset',
  })
    .formatToParts(new Date())
    .find((part) => part.type === 'timeZoneName')?.value;
  return offset && offset !== 'GMT' ? offset.replace('GMT', 'UTC') : 'UTC+0';
}

export function LocationsPanel({
  year,
  onMutated,
  revision = 0,
  refreshLocation,
}: PanelProps & {
  year: number;
  revision?: number;
  refreshLocation: (location: Pick<Location, 'id' | 'name'>) => void;
}) {
  const writes = useWrites(onMutated);
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<Location | 'new'>();
  const [inspectedId, setInspected] = useState('');
  const countryOptions = useId();
  const timeZoneOptions = useId();
  const locations = useRows<Location>(
    `locations?includeArchived=${archived}&year=${year}`,
    writes.revision + revision,
  );
  const orderedLocations = locations.rows.toSorted(
    (left, right) => locationOrder(left.code) - locationOrder(right.code),
  );
  const inspected = locations.rows.find(
    (location) => location.id === inspectedId,
  );
  const holidays = useRows<Holiday>(
    inspected ? `locations/${inspected.id}/holidays?year=${year}` : null,
    writes.revision + revision,
  );

  function open(location?: Location | 'new') {
    writes.clearError();
    setEditing(location);
  }
  const existing = editing === 'new' ? undefined : editing;

  function submit(data: FormData) {
    const { code, countryCode, subdivisionCode, calendarSource, ...fields } =
      Object.fromEntries(data);
    const country = String(countryCode).trim().toUpperCase();
    const subdivision = String(subdivisionCode).trim().toUpperCase();
    const regionCode = subdivision ? `${country}-${subdivision}` : country;
    const source = subdivision ? `${country} · ${subdivision}` : country;
    return writes.write(
      existing ? `locations/${existing.id}` : 'locations',
      existing ? 'PATCH' : 'POST',
      {
        ...fields,
        countryCode: country,
        subdivisionCode: subdivision || null,
        calendarSource:
          String(calendarSource).trim() || `Public holidays, ${source}`,
        ...(!existing && { code: String(code).trim() || regionCode }),
      },
    );
  }

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-label="Locations">
        <div className={styles.toolbar}>
          <div className={styles.locationHeading}>
            <h2>
              Locations
              {!locations.loading && !locations.error
                ? ` (${locations.rows.length})`
                : ''}
            </h2>
          </div>
          <ArchiveToggle
            checked={archived}
            change={(value) => {
              open();
              setInspected('');
              setArchived(value);
            }}
            label="Show archived Locations"
          />
          <AddButton label="Location" onClick={() => open('new')} />
        </div>
        {editing && (
          <Editor
            key={existing?.id ?? 'new'}
            title={existing ? `Edit ${existing.name}` : 'New location'}
            submitLabel={existing ? 'Save' : 'Create location'}
            busy={writes.busy}
            error={writes.errorFor()}
            submit={submit}
            close={() => open()}
          >
            <label className={styles.field}>
              Country or region
              <input
                name="countryCode"
                list={countryOptions}
                defaultValue={existing?.countryCode}
                placeholder="Choose a country or region"
                maxLength={2}
                required
              />
              <datalist id={countryOptions}>
                {regions.map((region) => (
                  <option
                    key={region}
                    value={region}
                    label={regionNames.of(region)}
                  />
                ))}
              </datalist>
            </label>
            <Field label="Name" name="name" value={existing?.name} required />
            <label className={styles.field}>
              Time zone
              <input
                name="timeZone"
                list={timeZoneOptions}
                defaultValue={existing?.timeZone}
                placeholder="Choose a time zone"
                required
              />
              <datalist id={timeZoneOptions}>
                {timeZones.map((zone) => (
                  <option key={zone} value={zone} />
                ))}
              </datalist>
            </label>
            <details className={styles.locationSource}>
              <summary>Location code and holiday source</summary>
              <Field
                label="Code"
                name="code"
                value={existing?.code}
                readOnly={Boolean(existing)}
              />
              <Field
                label="Subdivision code"
                name="subdivisionCode"
                value={existing?.subdivisionCode ?? ''}
              />
              <Field
                label="Calendar source"
                name="calendarSource"
                value={existing?.calendarSource}
              />
            </details>
          </Editor>
        )}
        <RowsState
          data={locations}
          empty={!locations.rows.length ? 'No Locations to show.' : undefined}
        />
        {locations.rows.length > 0 && (
          <div
            className={`${styles.tableScroll} ${styles.registryScroll}`}
            tabIndex={0}
            role="region"
            aria-label="Location registry"
          >
            <table className={`${styles.table} ${styles.registryTable}`}>
              <thead>
                <tr>
                  {['Code', 'Location', 'Time zone', 'Members', ''].map(
                    (heading) => (
                      <th key={heading} scope="col">
                        {heading || (
                          <span className={styles.visuallyHidden}>Actions</span>
                        )}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {orderedLocations.map((location) => (
                  <tr key={location.id}>
                    <td>
                      <span className={styles.code}>{location.code}</span>
                    </td>
                    <td className={styles.registryLocationName}>
                      {location.name}
                      {location.recordStatus === 'archived' && (
                        <span className={styles.badge}>Archived</span>
                      )}
                    </td>
                    <td title={location.timeZone}>
                      {utcOffset(location.timeZone)}
                    </td>
                    <td>{location.memberCount}</td>
                    <td>
                      <RecordActions
                        record={location}
                        resource="locations"
                        writes={writes}
                        edit={() => open(location)}
                        inspect={() => setInspected(location.id)}
                        icon
                        archiveDescription={`${location.name} will be hidden from pickers. Its holiday history is kept, and you can still find it with Show archived.`}
                        extraActions={[
                          {
                            label: 'Refresh holidays',
                            onClick: () => refreshLocation(location),
                            disabled: location.recordStatus === 'archived',
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {inspected && (
        <section
          className={styles.card}
          aria-label={`${inspected.name} holidays`}
        >
          <div className={styles.toolbar}>
            <h2>{inspected.name} holidays</h2>
            <p className={styles.subtitle}>
              {inspected.calendarSource} · {inspected.holidayCount}{' '}
              {inspected.holidayCount === 1 ? 'holiday' : 'holidays'} in {year}
              {' · Last refreshed '}
              {inspected.lastRefreshedAt
                ? refreshedDate.format(new Date(inspected.lastRefreshedAt))
                : 'never'}
            </p>
            <button type="button" onClick={() => setInspected('')}>
              Close holidays
            </button>
          </div>
          <RowsState
            data={holidays}
            empty={
              !holidays.rows.length
                ? 'No Holidays for this selection.'
                : undefined
            }
          />
          {holidays.rows.length > 0 && (
            <div
              className={styles.tableScroll}
              tabIndex={0}
              role="region"
              aria-label="Holiday records"
            >
              <table className={styles.table}>
                <thead>
                  <tr>
                    {['Date', 'Holiday', 'Portion', 'Source', 'Status'].map(
                      (heading) => (
                        <th key={heading} scope="col">
                          {heading}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {holidays.rows.map((holiday) => (
                    <tr key={holiday.id}>
                      <td className={styles.mono}>{holiday.date}</td>
                      <td>{holiday.name}</td>
                      <td>{displayStatus(holiday.portion)}</td>
                      <td>{displayStatus(holiday.source)}</td>
                      <td>
                        {holiday.confirmed ? (
                          'Confirmed'
                        ) : (
                          <abbr className={styles.badge} title="Estimated date">
                            est.
                          </abbr>
                        )}
                        {!holiday.effective && (
                          <span className={styles.badge}>Overridden</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
