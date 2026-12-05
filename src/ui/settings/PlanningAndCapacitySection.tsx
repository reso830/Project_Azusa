'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { getTeamDefaults } from '@/application/settings/team-defaults-service';
import { useRows, RowsState, type RecordState } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';
import styles from './settings.module.css';

type Defaults = Awaited<ReturnType<typeof getTeamDefaults>>;
type Team = RecordState & { trainId: string };
const numberOrNull = (value: string) => (value === '' ? null : Number(value));

export function PlanningAndCapacitySection() {
  const { selected } = useOrganizationContext();
  const [teamId, selectTeam] = useState('');
  const arts = useRows<RecordState>('trains?includeArchived=true', 0);
  const teams = useRows<Team>('teams?includeArchived=true', 0);
  const current =
    teams.rows.find(({ id }) => id === (teamId || selected.team?.id)) ??
    teams.rows[0];
  const art = arts.rows.find(({ id }) => id === current?.trainId);
  return (
    <>
      <div className={styles.toolbar}>
        <SettingsHeading title="Planning and capacity">
          How the Team plans, turns hours into capacity and velocity, and
          deducts time for overhead. Capacity comes from the{' '}
          <Link href="/calendar">Team calendar</Link>.
        </SettingsHeading>
        {current && (
          <div className={styles.breadcrumb}>
            <strong>{art?.name}</strong>
            <span aria-hidden="true">›</span>
            <select
              aria-label="Team"
              value={current.id}
              onChange={(event) => selectTeam(event.target.value)}
            >
              {arts.rows.map(({ id, name }) => (
                <optgroup key={id} label={name}>
                  {teams.rows
                    .filter(({ trainId }) => trainId === id)
                    .map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                        {team.recordStatus === 'archived' ? ' (archived)' : ''}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
        )}
      </div>
      <RowsState data={arts} />
      <RowsState
        data={teams}
        empty={
          !current && (
            <>
              Create a Team in{' '}
              <Link href="/settings/organization/arts-and-teams">
                ARTs and teams
              </Link>{' '}
              to configure these settings.
            </>
          )
        }
      />
      {current && (
        <TeamDefaults
          key={current.id}
          teamId={current.id}
          artArchived={art?.recordStatus === 'archived'}
        />
      )}
    </>
  );
}

function TeamDefaults({
  teamId,
  artArchived,
}: {
  teamId: string;
  artArchived: boolean;
}) {
  const [data, setData] = useState<Defaults>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(
      `/api/settings/team-defaults?teamId=${encodeURIComponent(teamId)}`,
      { signal: controller.signal, cache: 'no-store' },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error('Team defaults unavailable');
        const payload = (await response.json()) as Defaults;
        if (!controller.signal.aborted) setData(payload);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [teamId, attempt]);
  if (error)
    return (
      <div role="alert" className={styles.problem}>
        Team defaults unavailable.{' '}
        <button
          className={styles.secondary}
          type="button"
          onClick={() => {
            setError(false);
            retry(attempt + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  if (!data) return <p role="status">Loading Team defaults…</p>;
  return <DefaultsForm initial={data} artArchived={artArchived} />;
}

function DefaultsForm({
  initial,
  artArchived,
}: {
  initial: Defaults;
  artArchived: boolean;
}) {
  const [saved, setSaved] = useState(initial);
  const { team, allocationDefaults } = saved;
  const readOnly = artArchived || team.recordStatus === 'archived';
  const [mode, setMode] = useState(team.deductionMode);
  const [overhead, setOverhead] = useState(
    saved.overheadDefaults.map((row) => ({
      categoryId: row.categoryId,
      fixedHoursValue: String(row.fixedHoursValue ?? ''),
      percentValue: String(row.percentValue ?? ''),
    })),
  );
  const [allocation, setAllocation] = useState(
    allocationDefaults.rows.map(({ teamOverridePct }) =>
      String(teamOverridePct ?? ''),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const allocationChanged = allocationDefaults.rows.some(
    ({ teamOverridePct }, index) =>
      String(teamOverridePct ?? '') !== allocation[index],
  );
  const total = allocationDefaults.rows.reduce(
    (sum, row, index) =>
      sum + (numberOrNull(allocation[index]!) ?? row.artDefaultPct),
    0,
  );
  const overheadField =
    mode === 'fixed_hours' ? 'fixedHoursValue' : 'percentValue';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || readOnly || (allocationChanged && total !== 100)) return;
    const form = new FormData(event.currentTarget);
    const changedOverhead = overhead
      .map(({ categoryId, fixedHoursValue, percentValue }) => ({
        categoryId,
        fixedHoursValue: numberOrNull(fixedHoursValue),
        percentValue: numberOrNull(percentValue),
      }))
      .filter((row, index) => {
        const previous = saved.overheadDefaults[index]!;
        return (
          row.fixedHoursValue !== previous.fixedHoursValue ||
          row.percentValue !== previous.percentValue
        );
      });
    const body = {
      teamId: team.id,
      planningStyle: form.get('planningStyle'),
      dailyStandupMinutes: Number(form.get('dailyStandupMinutes')),
      hoursPerDay: Number(form.get('hoursPerDay')),
      velocityRollingWindow: Number(form.get('velocityRollingWindow')),
      seedNormalizedVelocity: numberOrNull(
        String(form.get('seedNormalizedVelocity')),
      ),
      deductionMode: mode,
      ...(changedOverhead.length > 0 && { overheadDefaults: changedOverhead }),
      ...(allocationChanged && {
        allocationOverrides: allocationDefaults.rows.map(
          ({ categoryId }, index) => ({
            categoryId,
            overridePct: numberOrNull(allocation[index]!),
          }),
        ),
      }),
    };
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch('/api/settings/team-defaults', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(
          payload.error?.message ?? 'Could not save Team defaults.',
        );
      setSaved(payload);
      setMessage({ error: false, text: 'Team defaults saved.' });
    } catch (error) {
      setMessage({
        error: true,
        text:
          error instanceof Error
            ? error.message
            : 'Could not save Team defaults.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.stack} onSubmit={(event) => void submit(event)}>
      {readOnly && <p className={styles.warning}>Archived — read-only</p>}
      <fieldset
        disabled={busy || readOnly}
        className={styles.card}
        aria-label="Planning style"
      >
        <h3>Planning style</h3>
        <p className={styles.description}>
          Decides what each person’s load ring measures on Sprint planning. SP
          stays team-level in both.
        </p>
        <div className={styles.tiles}>
          {[
            [
              'owner',
              'Owner model',
              'Each item’s SP counts toward its owner.',
              'Person load = owned SP + held buffers vs. forecast SP (dev days × velocity).',
            ],
            [
              'distributed',
              'Distributed model',
              'Work is split into tasks across people.',
              'Person load = assigned task hours + buffers as hours vs. development hours. The owner is still required.',
            ],
          ].map(([value, label, description, rule]) => (
            <label className={styles.model} key={value}>
              <span>
                <input
                  type="radio"
                  name="planningStyle"
                  value={value}
                  defaultChecked={team.planningStyle === value}
                />{' '}
                <strong>{label}</strong>
              </span>
              <span>{description}</span>
              <small className={styles.description}>{rule}</small>
            </label>
          ))}
        </div>
        <p className={styles.status}>
          Each Sprint keeps the model it started with. A change applies from the
          next Sprint.
        </p>
      </fieldset>
      <fieldset
        disabled={busy || readOnly}
        className={styles.card}
        aria-label="Capacity and velocity"
      >
        <h3>Capacity and velocity</h3>
        <p className={styles.description}>
          Turns each person’s day into dev hours, and dev hours into story
          points.
        </p>
        <div className={styles.tiles}>
          {(
            [
              [
                'hoursPerDay',
                'Workday hours',
                1,
                24,
                0.5,
                'h per day',
                'A full working day before leave, FTE, and overhead deductions.',
              ],
              [
                'dailyStandupMinutes',
                'Daily stand-up',
                0,
                120,
                15,
                'min',
                'Prefills the Daily row in the Team calendar’s ceremonies.',
              ],
              [
                'velocityRollingWindow',
                'Velocity rolling window',
                1,
                12,
                1,
                'Sprints',
                'How many recent Sprints are averaged.',
              ],
              [
                'seedNormalizedVelocity',
                'Seed velocity',
                0,
                1000,
                'any',
                'SP per day',
                'Used until the window has enough history.',
              ],
            ] as const
          ).map(([name, label, min, max, step, unit, help]) => (
            <label key={name} className={styles.tile}>
              {label}
              <span className={styles.unitField}>
                <input
                  aria-label={label}
                  type="number"
                  name={name}
                  min={min}
                  max={max}
                  step={step}
                  defaultValue={team[name] ?? ''}
                  required={name !== 'seedNormalizedVelocity'}
                />
                <span>{unit}</span>
              </span>
              <small className={styles.description}>{help}</small>
            </label>
          ))}
        </div>
        <div className={styles.status}>
          <p>A Sprint uses the first velocity it finds, in this order:</p>
          <strong>Sprint override › PI override › Rolling velocity</strong>
          <p>
            The PI override is set on the Capacity planner, the Sprint override
            on Sprint planning. Each Sprint keeps the value it started with.
          </p>
        </div>
      </fieldset>
      <fieldset
        disabled={busy || readOnly}
        className={styles.card}
        aria-label="Overhead deduction defaults"
      >
        <div className={styles.toolbar}>
          <div>
            <h3>Overhead deduction defaults</h3>
            <p className={styles.description}>
              Prefill per-person, per-Sprint overhead deductions when bulk
              applying on the Capacity planner. Overhead is always hours, never
              SP. Members with the PO or SM role are never counted in capacity.
            </p>
          </div>
          <div className={styles.mode}>
            {(
              [
                ['fixed_hours', 'Fixed hours'],
                ['percent', '% of available capacity'],
              ] as const
            ).map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="deductionMode"
                  checked={mode === value}
                  onChange={() => setMode(value)}
                />{' '}
                {label}
              </label>
            ))}
          </div>
        </div>
        <div className={styles.tiles}>
          {saved.overheadDefaults.map((row, index) => (
            <label key={row.categoryId} className={styles.tile}>
              <span>
                <span
                  className={styles.swatch}
                  style={{ background: row.color }}
                />
                {row.categoryName}
              </span>
              <span className={styles.unitField}>
                <input
                  aria-label={row.categoryName}
                  type="number"
                  min="0"
                  max={mode === 'fixed_hours' ? 744 : 100}
                  step={mode === 'fixed_hours' ? 0.25 : 'any'}
                  value={overhead[index]![overheadField]}
                  onChange={(event) =>
                    setOverhead(
                      overhead.map((item, itemIndex) =>
                        index === itemIndex
                          ? { ...item, [overheadField]: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <span>{mode === 'fixed_hours' ? 'h' : '%'}</span>
              </span>
              <small className={styles.description}>
                {row.categoryName.toLowerCase() === 'training'
                  ? 'Time set aside for learning and training.'
                  : row.categoryName.toLowerCase() === 'general work'
                    ? 'Time for ceremonies, meetings, and general work.'
                    : 'Default deduction per person, per Sprint.'}
              </small>
            </label>
          ))}
        </div>
        {!overhead.length && <p>No active overhead categories.</p>}
      </fieldset>
      <fieldset
        disabled={busy || readOnly}
        className={styles.card}
        aria-label="Team allocation defaults"
      >
        <h3>Team allocation defaults</h3>
        <p className={styles.description}>
          Prefills the Team’s development split when a PI is created. Adjust
          per-PI allocations on the Capacity planner.
        </p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Category</th>
                <th>ART default</th>
                <th>Team override</th>
                <th>Effective %</th>
              </tr>
            </thead>
            <tbody>
              {allocationDefaults.rows.map((row, index) => (
                <tr key={row.categoryId}>
                  <th scope="row">
                    <span
                      className={styles.swatch}
                      style={{ background: row.color }}
                    />
                    {row.categoryName}
                  </th>
                  <td>{row.artDefaultPct}%</td>
                  <td>
                    <span className={styles.unitField}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        placeholder="Inherit"
                        aria-label={`Team override for ${row.categoryName}`}
                        value={allocation[index]}
                        onChange={(event) =>
                          setAllocation(
                            allocation.map((value, position) =>
                              index === position ? event.target.value : value,
                            ),
                          )
                        }
                      />
                      <span>%</span>
                    </span>
                  </td>
                  <td>
                    {numberOrNull(allocation[index]!) ?? row.artDefaultPct}%
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3}>
                  Development total
                </th>
                <td>{total}%</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {total !== 100 && (
          <p className={styles.warning}>
            Development allocations must total 100%.
          </p>
        )}
      </fieldset>
      <div className={styles.toolbar}>
        <div aria-live="polite">
          {message && (
            <p className={message.error ? styles.problem : styles.status}>
              {message.text}
            </p>
          )}
        </div>
        <button
          className={styles.primary}
          type="submit"
          disabled={readOnly || busy || (allocationChanged && total !== 100)}
        >
          {busy ? 'Saving…' : 'Save Team defaults'}
        </button>
      </div>
    </form>
  );
}
