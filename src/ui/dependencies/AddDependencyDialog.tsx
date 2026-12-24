'use client';

import { useEffect, useRef, useState } from 'react';
import { api, MutationDialog } from '../organization/controls';
import w from '../work-items/work-items.module.css';
import s from './dependencies.module.css';

type Candidate = {
  id: string;
  workItemKey: string;
  title: string;
  teamName: string;
  sprintName: string | null;
  alreadyLinked: boolean;
  wouldCreateCycle: boolean;
  timingAdvisory: string | null;
};
export type ExternalRecord = {
  id: string;
  title: string;
  provider: string;
  contact: string | null;
  expectedDate: string | null;
  landingSprintId: string | null;
  landingSprintName: string | null;
  status: 'upcoming' | 'arrived';
  note: string | null;
  mutationVersion: number;
  calendarStatus: { state: string; tone: string; label: string };
  linkedWorkItems: {
    id: string;
    workItemKey: string;
    title: string;
    teamName: string;
    sprintName: string | null;
    isRemoved: boolean;
  }[];
  alreadyLinked: boolean;
};
export type SprintOption = { id: string; name: string };

export function Segmented<T extends string>({
  label,
  value,
  options,
  change,
  disabled,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  change: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <span>{label}</span>
      <div role="radiogroup" aria-label={label} className={s.segmented}>
        {options.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            disabled={disabled && value !== id}
            onClick={() => change(id)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SprintSelect({
  sprints,
  value,
  current,
  empty = 'From expected date',
}: {
  sprints: readonly SprintOption[];
  value?: string | null;
  current?: SprintOption | null;
  empty?: string;
}) {
  const options =
    current && !sprints.some((o) => o.id === current.id)
      ? [current, ...sprints]
      : sprints;
  return (
    <label className={s.field}>
      Landing Sprint
      <select name="landingSprintId" defaultValue={value ?? ''}>
        <option value="">{empty}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

// Abort the previous search whenever the query inputs change.
function useSearch<T>(path: string | null) {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<Record<string, T[]>>(path, controller.signal)
        .then((r) => setRows(Object.values(r)[0] ?? []))
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path]);
  return rows;
}

const text = (form: FormData, name: string) =>
  String(form.get(name) ?? '').trim() || null;

export function AddDependencyDialog({
  mode,
  trainId,
  piId,
  workItemId,
  workItemKey,
  boardTeamId,
  consumers = [],
  sprints,
  timeZone,
  close,
  saved,
}: {
  mode: 'work_item' | 'board_external';
  trainId: string;
  piId: string | null;
  workItemId?: string;
  workItemKey?: string;
  boardTeamId?: string;
  consumers?: readonly { id: string; workItemKey: string; title: string }[];
  sprints: readonly SprintOption[];
  timeZone: string;
  close: () => void;
  saved: () => void;
}) {
  const board = mode === 'board_external';
  const [type, setType] = useState<'work_item' | 'external'>(
    board ? 'external' : 'work_item',
  );
  const [direction, setDirection] = useState<'needs' | 'needed_by'>('needs');
  const [q, setQ] = useState('');
  const [picked, pick] = useState<string>();
  const [consumer, setConsumer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const tz = '&tz=' + encodeURIComponent(timeZone);
  const query = '&q=' + encodeURIComponent(q.trim());
  const candidates = useSearch<Candidate>(
    type === 'work_item' && workItemId
      ? `/api/dependencies/candidates?workItemId=${workItemId}&direction=${direction}${query}${tz}`
      : null,
  );
  const records = useSearch<ExternalRecord>(
    type === 'external'
      ? `/api/external-dependencies?trainId=${trainId}${workItemId ? '&workItemId=' + workItemId : ''}${query}${tz}`
      : null,
  );
  const candidate = candidates.find((c) => c.id === picked);
  const record = records.find((r) => r.id === picked);
  const target = board ? consumer : workItemId!;
  const ready =
    type === 'work_item' ? Boolean(candidate) : Boolean(target) || !board;

  async function submit(form: FormData) {
    if (type === 'work_item') {
      const [from, to] =
        direction === 'needs' ? [picked, workItemId] : [workItemId, picked];
      await api('/api/dependencies', undefined, 'POST', {
        fromWorkItemId: from,
        toWorkItemId: to,
        name: text(form, 'name'),
        note: text(form, 'note'),
      });
    } else if (record) {
      await api(
        `/api/external-dependencies/${record.id}/links`,
        undefined,
        'POST',
        { workItemId: target },
      );
    } else {
      await api('/api/external-dependencies', undefined, 'POST', {
        trainId,
        piId,
        boardTeamId: board ? boardTeamId : null,
        title: text(form, 'title'),
        provider: text(form, 'provider'),
        contact: text(form, 'contact'),
        expectedDate: text(form, 'expectedDate'),
        landingSprintId: text(form, 'landingSprintId'),
        note: text(form, 'note'),
        workItemIds: [target],
      });
    }
    saved();
  }

  return (
    <MutationDialog
      title="Add dependency"
      busy={busy}
      close={() => !writing.current && close()}
      className={w.actionDialog}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (writing.current || !ready) return;
          const form = new FormData(event.currentTarget);
          writing.current = true;
          setBusy(true);
          setError('');
          try {
            await submit(form);
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : 'The dependency could not be saved.',
            );
          } finally {
            writing.current = false;
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <div className={s.switches}>
            <Segmented
              label="Type"
              value={type}
              disabled={board}
              options={[
                ['work_item', 'Work item'],
                ['external', 'External'],
              ]}
              change={(next) => {
                setType(next);
                pick(undefined);
                setQ('');
                if (next === 'external') setDirection('needs');
              }}
            />
            <Segmented
              label="Direction"
              value={direction}
              disabled={type === 'external'}
              options={[
                ['needs', 'Needs'],
                ['needed_by', 'Needed by'],
              ]}
              change={(next) => {
                setDirection(next);
                pick(undefined);
              }}
            />
          </div>
          {board && (
            <label className={s.field}>
              For work item
              <select
                name="consumer"
                required
                value={consumer}
                onChange={(e) => setConsumer(e.target.value)}
              >
                <option value="">Choose a work item on this board</option>
                {consumers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.workItemKey} · {c.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={s.field}>
            {type === 'work_item' ? 'Item' : 'Reuse an existing dependency'}
            <input
              type="search"
              value={q}
              placeholder={
                type === 'work_item'
                  ? 'Search by key or title'
                  : 'Search by title or provider'
              }
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          {type === 'work_item' ? (
            <div className={s.results} aria-label="Matching work items">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={picked === c.id}
                  disabled={c.alreadyLinked || c.wouldCreateCycle}
                  title={
                    c.alreadyLinked
                      ? 'Already linked'
                      : c.wouldCreateCycle
                        ? 'This link would create a cycle'
                        : undefined
                  }
                  onClick={() => pick(c.id)}
                >
                  <span>{c.workItemKey}</span>
                  <span>{c.title}</span>
                  <span>
                    {c.alreadyLinked
                      ? 'Already linked'
                      : c.wouldCreateCycle
                        ? 'Would create a cycle'
                        : `${c.teamName} · ${c.sprintName ?? 'Backlog'}`}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className={s.results} aria-label="Existing dependencies">
              {records.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={picked === r.id}
                  disabled={!board && r.alreadyLinked}
                  onClick={() => pick(picked === r.id ? undefined : r.id)}
                >
                  <span>{r.provider}</span>
                  <span>{r.title}</span>
                  <span>
                    {!board && r.alreadyLinked
                      ? 'Already linked'
                      : r.calendarStatus.label}
                  </span>
                </button>
              ))}
            </div>
          )}
          {type === 'work_item' && candidate?.timingAdvisory && (
            <p className={w.dialogNotice} role="status">
              {candidate.timingAdvisory}
            </p>
          )}
          {type === 'work_item' && (
            <div className={s.pair}>
              <label className={s.field}>
                Name (optional)
                <input name="name" maxLength={160} />
              </label>
              <label className={s.field}>
                Note (optional)
                <input name="note" maxLength={2000} />
              </label>
            </div>
          )}
          {type === 'external' && !record && (
            <>
              <label className={s.field}>
                What
                <input name="title" required maxLength={160} />
              </label>
              <div className={s.pair}>
                <label className={s.field}>
                  Who owns it
                  <input name="provider" required maxLength={120} />
                </label>
                <label className={s.field}>
                  Contact (optional)
                  <input name="contact" maxLength={200} />
                </label>
              </div>
              <div className={s.pair}>
                <label className={s.field}>
                  Expected by
                  <input name="expectedDate" type="date" />
                </label>
                <SprintSelect sprints={sprints} />
              </div>
              <label className={s.field}>
                Note (optional)
                <input name="note" maxLength={2000} />
              </label>
              <p className={w.dialogNotice}>
                External dependencies show on the item and the PI board with
                their date. Azusa can&apos;t track their progress, so update the
                date if it moves.
              </p>
            </>
          )}
          {type === 'external' && record && (
            <p className={w.dialogNotice}>
              Link {record.title} ({record.provider}) to{' '}
              {board
                ? (consumers.find((c) => c.id === consumer)?.workItemKey ??
                  'the chosen work item')
                : workItemKey}
              .
            </p>
          )}
          {error && (
            <p role="alert" className={w.error}>
              {error}
            </p>
          )}
          <footer className={w.dialogFooter}>
            <button type="button" className={w.quiet} onClick={close}>
              Cancel
            </button>
            <button type="submit" className={w.primary} disabled={!ready}>
              {busy ? 'Saving…' : 'Add dependency'}
            </button>
          </footer>
        </fieldset>
      </form>
    </MutationDialog>
  );
}
