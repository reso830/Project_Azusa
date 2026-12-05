'use client';

import { Fragment, useState } from 'react';
import { getServerTodayIsoDate } from '@/domain/calendar/iso-week';
import {
  computeTeamIterationSchedule,
  suggestYywwName,
} from '@/domain/organization/cadence';
import {
  AddButton,
  ArchiveToggle,
  Editor,
  Field,
  Picker,
  RecordActions,
  RowsState,
  optionsFor,
  useRows,
  useWrites,
  type PanelProps,
  type RecordState,
} from './controls';
import styles from './organization.module.css';

type Iteration = Parameters<typeof computeTeamIterationSchedule>[0];
type Pi = RecordState & {
  startDate: string;
  endDate: string;
  lifecycleStatus: string;
  iterations: Iteration[];
};
type Team = RecordState & { sprintOffsetWorkdays: -1 | 0 | 1 };
type Editing =
  | { type: 'pi'; record?: Pi }
  | { type: 'iteration'; piId: string; record?: Iteration };

const formatDate = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const dayLabel = (iso: string) =>
  formatDate.format(new Date(iso + 'T00:00:00Z'));
function durationWeeks(start: string, end: string) {
  return Math.ceil(((Date.parse(end) - Date.parse(start)) / 86400000 + 1) / 7);
}

function IterationFields({ record }: { record?: Iteration }) {
  const [name, setName] = useState(record?.name ?? '');
  const [end, setEnd] = useState(record?.endDate ?? '');
  return (
    <>
      <label className={styles.field}>
        Name
        <input
          name="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <Picker
        label="Iteration kind"
        name="kind"
        defaultValue={record?.kind ?? 'development'}
        options={[
          { value: 'development', label: 'Development' },
          { value: 'ip', label: 'IP' },
        ]}
      />
      <Field
        label="Start date"
        name="startDate"
        type="date"
        value={record?.startDate}
        required
      />
      <label className={styles.field}>
        End date
        <input
          type="date"
          name="endDate"
          required
          value={end}
          onChange={(event) => setEnd(event.target.value)}
        />
      </label>
      <button
        type="button"
        onClick={() => setName(suggestYywwName(end))}
        disabled={!/^\d{4}-\d{2}-\d{2}$/.test(end)}
      >
        Suggest YYWW
      </button>
    </>
  );
}

export function TrainsAndCadencePanel({ onMutated }: PanelProps) {
  const writes = useWrites(onMutated);
  const [archived, setArchived] = useState(false);
  const [trainId, setTrain] = useState('');
  const [previewId, setPreview] = useState('');
  const [expanded, setExpanded] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<Editing>();

  const arts = useRows<RecordState>(
    `trains?includeArchived=${archived}`,
    writes.revision,
  );
  const art = arts.rows.find(({ id }) => id === trainId) ?? arts.rows[0];
  const pis = useRows<Pi>(
    art ? `pis?trainId=${art.id}&includeArchived=${archived}` : null,
    writes.revision,
  );
  const teams = useRows<Team>(
    art ? `teams?trainId=${art.id}` : null,
    writes.revision,
  );
  const preview = teams.rows.find(({ id }) => id === previewId);
  const today = getServerTodayIsoDate();
  const current =
    pis.rows.find(
      (pi) =>
        pi.startDate <= today &&
        today <= pi.endDate &&
        pi.recordStatus === 'active',
    ) ?? pis.rows[0];
  const openPis = expanded ?? (current ? [current.id] : []);

  function open(draft?: Editing) {
    writes.clearError();
    setEditing(draft);
  }

  function submit(data: FormData) {
    if (!editing) return Promise.resolve(false);
    const values = Object.fromEntries(data);
    const id = editing.record?.id;
    if (editing.type === 'pi')
      return writes.write(
        id ? `pis/${id}` : 'pis',
        id ? 'PATCH' : 'POST',
        id ? values : { ...values, trainId: art?.id },
      );
    return writes.write(
      id ? `iterations/${id}` : `pis/${editing.piId}/iterations`,
      id ? 'PATCH' : 'POST',
      values,
    );
  }

  return (
    <section className={styles.card} aria-label="Iterations">
      <div className={styles.toolbar}>
        <div className={styles.treeScope}>
          <Picker
            label="ART"
            value={art?.id ?? ''}
            change={(id) => {
              open();
              setTrain(id);
              setPreview('');
              setExpanded(null);
            }}
            options={optionsFor(arts.rows)}
            placeholder="Select ART"
          />
          {art && !teams.loading && (
            <span className={styles.muted}>
              {teams.rows.length} {teams.rows.length === 1 ? 'Team' : 'Teams'}
            </span>
          )}
        </div>
        <div className={styles.treeControls}>
          <button
            type="button"
            className={styles.treeLink}
            disabled={pis.loading || pis.rows.length === 0}
            onClick={() => setExpanded(pis.rows.map(({ id }) => id))}
          >
            Expand all
          </button>
          <button
            type="button"
            className={styles.treeLink}
            onClick={() => setExpanded([])}
          >
            Collapse all
          </button>
          <ArchiveToggle
            checked={archived}
            change={(value) => {
              open();
              setArchived(value);
            }}
            label="Show archived"
          />
          <AddButton
            label="PI"
            disabled={!art || art.recordStatus === 'archived'}
            onClick={() => open({ type: 'pi' })}
          />
        </div>
      </div>
      {teams.rows.length > 0 && (
        <div className={styles.treePreview}>
          <Picker
            label="Team schedule preview"
            value={preview?.id ?? ''}
            change={setPreview}
            options={optionsFor(teams.rows)}
            placeholder="Canonical ART dates only"
          />
        </div>
      )}
      {editing && (
        <Editor
          key={`${editing.type}:${editing.record?.id ?? 'new'}`}
          title={`${editing.record ? 'Edit' : 'Add'} ${editing.type === 'pi' ? 'PI' : 'Iteration'}`}
          busy={writes.busy}
          error={writes.errorFor()}
          submit={submit}
          close={() => open()}
        >
          {editing.type === 'iteration' ? (
            <IterationFields record={editing.record} />
          ) : (
            <>
              <Field
                label="Name"
                name="name"
                required
                value={editing.record?.name}
              />
              <Field
                label="Start date"
                name="startDate"
                type="date"
                required
                value={editing.record?.startDate}
              />
              <Field
                label="End date"
                name="endDate"
                type="date"
                required
                value={editing.record?.endDate}
              />
            </>
          )}
        </Editor>
      )}
      <RowsState
        data={arts}
        empty={
          !art
            ? 'Create an ART in ARTs and teams before adding PIs.'
            : undefined
        }
      />
      {art && (
        <RowsState
          data={pis}
          empty={
            !pis.rows.length ? 'No PIs configured for this ART.' : undefined
          }
        />
      )}
      {pis.rows.length > 0 && (
        <div
          className={`${styles.cadenceRow} ${styles.treeHead}`}
          aria-hidden="true"
        >
          <span>Iteration</span>
          <span>Start</span>
          <span>End</span>
          <span>Length</span>
          <span>Status</span>
          <span />
        </div>
      )}
      {pis.rows.toReversed().map((pi) => {
        const visible = openPis.includes(pi.id);
        const status =
          pi.recordStatus === 'archived'
            ? 'Archived'
            : pi.lifecycleStatus === 'closed' || pi.endDate < today
              ? 'Done'
              : pi.startDate > today
                ? 'Upcoming'
                : 'Current';
        return (
          <Fragment key={pi.id}>
            <div
              role="group"
              aria-label={pi.name}
              className={`${styles.cadenceRow} ${styles.piTreeRow} ${status === 'Current' ? styles.piCurrentRow : ''}`}
            >
              <button
                type="button"
                className={styles.treeChoice}
                aria-expanded={visible}
                aria-controls={`piflow-${pi.id}`}
                onClick={() =>
                  setExpanded(
                    visible
                      ? openPis.filter((id) => id !== pi.id)
                      : [...openPis, pi.id],
                  )
                }
              >
                <span aria-hidden="true">{visible ? '⌄' : '›'}</span>
                {pi.name}
              </button>
              <time dateTime={pi.startDate}>{dayLabel(pi.startDate)}</time>
              <time dateTime={pi.endDate}>{dayLabel(pi.endDate)}</time>
              <span>
                {pi.iterations.length}{' '}
                {pi.iterations.length === 1 ? 'Sprint' : 'Sprints'}
              </span>
              <span>
                <span
                  className={`${styles.badge} ${status === 'Current' ? styles.treeCurrent : status === 'Upcoming' ? styles.treeUpcoming : status === 'Done' ? styles.treeDone : ''}`}
                >
                  {status}
                </span>
              </span>
              <RecordActions
                record={pi}
                resource="pis"
                writes={writes}
                edit={() => open({ type: 'pi', record: pi })}
                extraActions={[
                  {
                    label: 'New Sprint',
                    disabled: pi.recordStatus === 'archived',
                    onClick: () => {
                      if (!visible) setExpanded([...openPis, pi.id]);
                      open({ type: 'iteration', piId: pi.id });
                    },
                  },
                ]}
              />
            </div>
            <section
              id={`piflow-${pi.id}`}
              aria-label={`Sprints in ${pi.name}`}
              hidden={!visible}
            >
              {visible &&
                (!pi.iterations.length ? (
                  <p className={styles.treeEmpty}>
                    No Sprints configured for this PI.
                  </p>
                ) : (
                  pi.iterations.map((iteration) => {
                    const schedule = preview
                      ? computeTeamIterationSchedule(
                          iteration,
                          preview.id,
                          preview.sprintOffsetWorkdays,
                        )
                      : null;
                    const start =
                      schedule?.scheduledStartDate ?? iteration.startDate;
                    const end = schedule?.scheduledEndDate ?? iteration.endDate;
                    const now = start <= today && today <= end;
                    const weeks = durationWeeks(
                      iteration.startDate,
                      iteration.endDate,
                    );
                    return (
                      <div
                        key={iteration.id}
                        role="group"
                        aria-label={iteration.name}
                        className={`${styles.cadenceRow} ${styles.sprintTreeRow}`}
                      >
                        <span>
                          <strong>{iteration.name}</strong>{' '}
                          {now && (
                            <span
                              className={`${styles.badge} ${styles.treeCurrent}`}
                            >
                              Now
                            </span>
                          )}
                          {iteration.kind === 'ip' && (
                            <span
                              className={`${styles.badge} ${styles.treeCurrent}`}
                            >
                              IP
                            </span>
                          )}
                          {schedule && (
                            <small className={styles.treeDateNote}>
                              ART: {iteration.startDate} – {iteration.endDate}
                              <br />
                              Team: {start} – {end}
                            </small>
                          )}
                        </span>
                        <time dateTime={start}>{dayLabel(start)}</time>
                        <time dateTime={end}>{dayLabel(end)}</time>
                        <span>
                          {weeks} {weeks === 1 ? 'week' : 'weeks'}
                        </span>
                        <span />
                        <RecordActions
                          record={iteration}
                          resource="iterations"
                          writes={writes}
                          edit={() =>
                            open({
                              type: 'iteration',
                              piId: pi.id,
                              record: iteration,
                            })
                          }
                        />
                      </div>
                    );
                  })
                ))}
            </section>
          </Fragment>
        );
      })}
    </section>
  );
}
