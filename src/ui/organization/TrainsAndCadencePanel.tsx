'use client';

import { Fragment, useState } from 'react';
import { getServerTodayIsoDate } from '@/domain/calendar/iso-week';
import {
  suggestYywwName,
  validateIterationInPi,
} from '@/domain/organization/cadence';
import type { computeTeamIterationSchedule } from '@/domain/organization/cadence';
import { KumikoIcon } from '@/ui/icons/KumikoIcon';
import { SettingsArtPicker } from '@/ui/settings/SettingsArtPicker';
import {
  AddButton,
  ArchiveToggle,
  Editor,
  Field,
  Picker,
  RecordActions,
  RowsState,
  useRows,
  useWrites,
  type PanelProps,
  type RecordState,
} from './controls';
import styles from './organization.module.css';

type Iteration = Parameters<typeof computeTeamIterationSchedule>[0] &
  Pick<RecordState, 'recordStatus'> & { hasPlannedWork: boolean };
type Pi = RecordState & {
  startDate: string;
  endDate: string;
  lifecycleStatus: string;
  iterations: Iteration[];
};
type Editing =
  | { type: 'pi'; record?: Pi }
  | { type: 'iteration'; pi: Pi; record?: Iteration };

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

function IterationFields({
  record,
  pi,
  locked,
}: {
  record?: Iteration;
  pi: Pi;
  locked: boolean;
}) {
  const [name, setName] = useState(record?.name ?? '');
  const [namedManually, setNamedManually] = useState(Boolean(record));
  const [start, setStart] = useState(record?.startDate ?? '');
  const [end, setEnd] = useState(record?.endDate ?? '');
  const issue =
    start && end && !locked
      ? validateIterationInPi(
          { id: record?.id, startDate: start, endDate: end },
          pi,
          pi.iterations,
        )
      : undefined;
  let warning;
  if (issue?.reason === 'outside-pi')
    warning =
      end > pi.endDate
        ? `Ends after ${pi.name} ends (${dayLabel(pi.endDate)}).`
        : `Starts before ${pi.name} starts (${dayLabel(pi.startDate)}).`;
  else if (issue?.reason === 'overlap')
    warning = `Overlaps ${issue.conflictingRecord.name}.`;
  else if (issue?.reason === 'weekend-boundary')
    warning = 'Iteration dates must fall Monday through Friday.';
  else if (issue?.reason === 'date-order')
    warning = 'End date must be on or after start date.';
  return (
    <>
      <label className={styles.field}>
        Name
        <input
          name="name"
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setNamedManually(Boolean(event.target.value));
          }}
        />
      </label>
      <div className={styles.dialogFieldPair}>
        <label className={styles.field}>
          Start date
          <input
            type="date"
            name="startDate"
            required
            readOnly={locked}
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label className={styles.field}>
          End date
          <input
            type="date"
            name="endDate"
            required
            readOnly={locked}
            value={end}
            onChange={(event) => {
              const next = event.target.value;
              setEnd(next);
              if (!namedManually) {
                setName(next ? suggestYywwName(next) : '');
              }
            }}
          />
        </label>
      </div>
      {locked && (
        <p className={styles.dialogNote}>
          <KumikoIcon name="lock" size={16} />
          Dates are locked since the PI has started.
        </p>
      )}
      {warning && (
        <p className={styles.sprintWarning} role="status">
          <KumikoIcon name="warning" size={16} />
          {warning}
        </p>
      )}
      <details className={styles.sprintType}>
        <summary>Sprint type</summary>
        <Picker
          label="Iteration kind"
          name="kind"
          defaultValue={record?.kind ?? 'development'}
          options={[
            { value: 'development', label: 'Development' },
            { value: 'ip', label: 'IP' },
          ]}
        />
      </details>
    </>
  );
}

export function TrainsAndCadencePanel({ onMutated }: PanelProps) {
  const writes = useWrites(onMutated);
  const [archived, setArchived] = useState(false);
  const [trainId, setTrain] = useState('');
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
  const teams = useRows<RecordState>(
    art ? `teams?trainId=${art.id}` : null,
    writes.revision,
  );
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
      id ? `iterations/${id}` : `pis/${editing.pi.id}/iterations`,
      id ? 'PATCH' : 'POST',
      values,
    );
  }

  return (
    <section className={styles.card} aria-label="Iterations">
      <div className={styles.toolbar}>
        <div className={styles.treeScope}>
          {art && (
            <SettingsArtPicker
              arts={arts.rows}
              value={art.id}
              onChange={(id) => {
                open();
                setTrain(id);
                setExpanded(null);
              }}
            />
          )}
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
      {editing && (
        <Editor
          key={`${editing.type}:${editing.record?.id ?? 'new'}`}
          title={
            editing.record
              ? `Edit ${editing.record.name}`
              : editing.type === 'pi'
                ? 'New PI'
                : 'New Sprint'
          }
          subtitle={
            editing.type === 'iteration'
              ? editing.record
                ? `${editing.pi.name} · ${editing.record.kind === 'ip' ? 'Innovation and Planning' : 'Development'} Sprint`
                : editing.pi.name
              : undefined
          }
          dialogClassName={styles.settingsDialog}
          submitLabel={
            editing.record
              ? 'Save'
              : editing.type === 'pi'
                ? 'Create PI'
                : 'Add Sprint'
          }
          busy={writes.busy}
          error={writes.errorFor()}
          submit={submit}
          close={() => open()}
        >
          {editing.type === 'iteration' ? (
            <IterationFields
              record={editing.record}
              pi={editing.pi}
              locked={
                editing.pi.startDate <= today ||
                editing.pi.lifecycleStatus !== 'planning'
              }
            />
          ) : (
            <>
              <Field
                label="Name"
                name="name"
                required
                value={editing.record?.name}
              />
              <div className={styles.dialogFieldPair}>
                <Field
                  label="Start date"
                  name="startDate"
                  type="date"
                  required
                  value={editing.record?.startDate}
                  readOnly={
                    editing.record &&
                    (editing.record.startDate <= today ||
                      editing.record.lifecycleStatus !== 'planning')
                  }
                />
                <Field
                  label="End date"
                  name="endDate"
                  type="date"
                  required
                  value={editing.record?.endDate}
                  readOnly={
                    editing.record &&
                    (editing.record.startDate <= today ||
                      editing.record.lifecycleStatus !== 'planning')
                  }
                />
              </div>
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
          <span>Name</span>
          <span>Start</span>
          <span>End</span>
          <span>Length</span>
          <span>Status</span>
          <span />
        </div>
      )}
      {pis.rows.toReversed().map((pi) => {
        const visible = openPis.includes(pi.id);
        const started =
          pi.startDate <= today || pi.lifecycleStatus !== 'planning';
        const piArchived = pi.recordStatus === 'archived';
        const deleteBlocked = pi.iterations.length > 0;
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
                <KumikoIcon name="chevron" size={13} />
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
                  className={`${styles.badge} ${status === 'Current' ? styles.piCurrentPill : status === 'Upcoming' ? styles.treeUpcoming : status === 'Done' ? styles.treeDone : ''}`}
                >
                  {status}
                </span>
              </span>
              <RecordActions
                record={pi}
                resource="pis"
                writes={writes}
                icon
                className={styles.cadenceRecordMenu}
                allowDelete={piArchived}
                deleteDisabled={
                  deleteBlocked ? 'Remove its Sprints first' : undefined
                }
                dialogClassName={styles.settingsDialog}
                archiveDescription={`${pi.name} will be hidden from pickers and boards. Its Sprints, commitments and history are kept, and you can find it with Show archived.`}
                edit={() => open({ type: 'pi', record: pi })}
                extraActions={
                  piArchived
                    ? []
                    : [
                        {
                          label: 'New Sprint',
                          disabled: started,
                          reason: started
                            ? 'PI has started: its Sprints are locked'
                            : undefined,
                          onClick: () => {
                            if (!visible) setExpanded([...openPis, pi.id]);
                            open({ type: 'iteration', pi });
                          },
                        },
                      ]
                }
              />
            </div>
            <section
              id={`piflow-${pi.id}`}
              aria-label={`Sprints in ${pi.name}`}
              hidden={!visible}
            >
              {visible &&
                (!pi.iterations.length ? (
                  <p className={styles.sprintTreeEmpty}>
                    No Sprints configured for this PI.
                  </p>
                ) : (
                  pi.iterations.map((iteration) => {
                    const { startDate: start, endDate: end } = iteration;
                    const archivedSprint =
                      iteration.recordStatus === 'archived';
                    const now =
                      !archivedSprint && start <= today && today <= end;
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
                        </span>
                        <time dateTime={start}>{dayLabel(start)}</time>
                        <time dateTime={end}>{dayLabel(end)}</time>
                        <span>
                          {weeks} {weeks === 1 ? 'week' : 'weeks'}
                        </span>
                        <span>
                          {archivedSprint && (
                            <span className={styles.badge}>Archived</span>
                          )}
                        </span>
                        <RecordActions
                          record={iteration}
                          resource="iterations"
                          writes={writes}
                          icon
                          className={styles.cadenceRecordMenu}
                          dialogClassName={styles.settingsDialog}
                          archiveDescription={`${iteration.name} will be hidden from pickers and boards, and its hours will be removed from PI capacity. Its history is kept, and you can find it with Show archived.`}
                          deleteDisabled={
                            iteration.hasPlannedWork
                              ? 'Has planned work; archive instead'
                              : started
                                ? 'PI has started: archive instead'
                                : undefined
                          }
                          deleteLabel="Delete Sprint"
                          deleteActionLabel="Delete Sprint"
                          deleteDescription={
                            <p>
                              This permanently removes {iteration.name} from{' '}
                              {pi.name}. It can’t be undone.
                            </p>
                          }
                          edit={
                            archivedSprint || piArchived
                              ? undefined
                              : () =>
                                  open({
                                    type: 'iteration',
                                    pi,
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
