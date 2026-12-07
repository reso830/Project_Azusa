'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CalendarViewQuerySchema } from '../../domain/calendar/schemas';
import { KumikoIcon } from '../icons/KumikoIcon';
import { useOrganizationContext } from '../shell/OrganizationContext';
import {
  CalendarGrid,
  type CalendarView,
  type CalendarMutation,
} from './CalendarGrid';
import { CalendarKey } from './CalendarKey';
import { CalendarTables } from './CalendarTables';
import { DayEntryModal } from './DayEntryModal';
import { MilestoneModal } from './MilestoneModal';
import styles from './calendar.module.css';

type Result = { key: string; view?: CalendarView; error?: string };
type Editor =
  | { kind: 'cell'; memberId: string; date: string }
  | { kind: 'milestone'; date?: string };

async function errorMessage(response: Response) {
  const body = await response.json().catch(() => null);
  const detail = body?.error?.details?.[0]?.message;
  return typeof detail === 'string'
    ? detail
    : (body?.error?.message ?? 'The calendar request failed.');
}

function CommitmentLock({ committed }: { committed: boolean }) {
  if (committed) return <KumikoIcon name="lock" size={12} />;
  return (
    <svg
      aria-hidden="true"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
    >
      <path d="M5 11H19V21H5Z M8 11V7.5A4 4 0 0 1 15.6 6" />
    </svg>
  );
}

export function TeamCalendarWorkspace() {
  const router = useRouter();
  const search = useSearchParams();
  const { selected, loading, unavailable, refresh, setSelection } =
    useOrganizationContext();
  const [result, setResult] = useState<Result>();
  const [revision, setRevision] = useState(0);
  const [hours, setHours] = useState(false);
  const [notice, setNotice] = useState(false);
  const [dismissed, setDismissed] = useState('');
  const [editor, setEditor] = useState<{ key: string; value: Editor }>();
  const [advisory, setAdvisory] = useState<{
    key: string;
    messages: string[];
  }>();
  const saving = useRef(false);
  const linkEntry = useRef<{ raw: string; selection: string }>(undefined);
  const raw = search.toString();
  const linked =
    raw !== dismissed &&
    ['teamId', 'piId', 'iterationId'].some((name) => search.has(name));
  const parsed = CalendarViewQuerySchema.safeParse({
    teamId: search.get('teamId'),
    piId: search.get('piId'),
    iterationId: search.get('iterationId'),
  });
  const validLink =
    parsed.success &&
    ['teamId', 'piId', 'iterationId'].every(
      (name) => search.getAll(name).length === 1,
    );
  const selection = {
    teamId: selected.team?.id,
    piId: selected.pi?.id,
    iterationId: selected.iteration?.id,
  };
  const selectionKey = Object.values(selection).join('/');
  const current = linked && validLink ? parsed.data : selection;
  const { teamId, piId, iterationId } = current;
  const key =
    teamId && piId && iterationId ? `${teamId}/${piId}/${iterationId}` : '';
  const view = result?.key === key ? result.view : undefined;
  const failure = result?.key === key ? result.error : undefined;

  useEffect(() => {
    if (!linked) {
      linkEntry.current = undefined;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Allow the same deep link to be used after the router clears it.
      if (!raw && dismissed) setDismissed('');
      return;
    }
    if (loading) return;
    if (!validLink) {
      setDismissed(raw);
      setNotice(true);
      router.replace('/calendar');
      return;
    }
    if (linkEntry.current?.raw !== raw)
      linkEntry.current = { raw, selection: selectionKey };
    if (
      linkEntry.current.selection !== selectionKey ||
      (view &&
        !view.readOnly &&
        teamId &&
        piId &&
        iterationId &&
        setSelection({ teamId, piId, iterationId }))
    ) {
      setDismissed(raw);
      router.replace('/calendar');
    }
  }, [
    dismissed,
    iterationId,
    linked,
    loading,
    piId,
    raw,
    router,
    selectionKey,
    setSelection,
    teamId,
    validLink,
    view,
  ]);

  useEffect(() => {
    if (!teamId || !piId || !iterationId || loading || (linked && !validLink))
      return;
    const controller = new AbortController();
    const query = new URLSearchParams({ teamId, piId, iterationId });
    async function load() {
      try {
        const response = await fetch(`/api/calendar?${query}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (linked && [400, 404, 409].includes(response.status)) {
          setNotice(true);
          setDismissed(raw);
          router.replace('/calendar');
          return;
        }
        if (!response.ok) throw new Error(await errorMessage(response));
        const data = (await response.json()) as CalendarView;
        if (!controller.signal.aborted) setResult({ key, view: data });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            key,
            error:
              error instanceof Error
                ? error.message
                : 'Calendar could not be loaded.',
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [
    iterationId,
    key,
    linked,
    loading,
    piId,
    raw,
    revision,
    router,
    teamId,
    validLink,
  ]);

  const mutate: CalendarMutation = async (path, method, body) => {
    if (!view || view.readOnly || saving.current) return false;
    saving.current = true;
    try {
      const response = await fetch(`/api/calendar/${path}`, {
        method,
        ...(body && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const data = (await response.json()) as { warnings?: string[] };
      const labels: Record<string, string> = {
        overlaps_full_day_absence: 'Overtime overlaps a full-day absence.',
        overlaps_planned_overtime: 'This absence overlaps planned overtime.',
        outside_sprint_window: 'Overtime is outside an assigned Sprint window.',
      };
      setAdvisory({
        key,
        messages: (data.warnings ?? []).map(
          (warning) => labels[warning] ?? warning,
        ),
      });
      setRevision((value) => value + 1);
      return true;
    } finally {
      saving.current = false;
    }
  };

  const activeEditor = editor?.key === key ? editor.value : undefined;
  const editingMember =
    activeEditor?.kind === 'cell'
      ? view?.members.find(
          (member) => member.memberId === activeEditor.memberId,
        )
      : undefined;
  const retry = () => {
    setResult(undefined);
    setRevision((value) => value + 1);
    if (unavailable) void refresh();
  };
  return (
    <div className={styles.workspace}>
      <header className={styles.titleRow}>
        <h1>Team calendar</h1>
        <Link href="/sprint-planning">
          <KumikoIcon name="sprint-plan" size={16} />
          Sprint planning
        </Link>
        <Link
          href={
            teamId && piId
              ? `/capacity?${new URLSearchParams({ teamId, piId })}`
              : '/capacity'
          }
        >
          <KumikoIcon name="capacity" size={16} />
          Capacity planner
        </Link>
      </header>
      {notice && (
        <p className={styles.banner} role="status">
          That calendar link could not be opened. Showing the active selection.{' '}
          <button onClick={() => setNotice(false)}>Dismiss</button>
        </p>
      )}
      {view?.readOnly && (
        <p className={styles.banner} role="status">
          Viewing archived {view.team.name} · {view.pi.name}
          {view.archivedSprint && ` · ${view.iteration.name}`} (read-only){' '}
          <button
            onClick={() => {
              setDismissed(raw);
              router.replace('/calendar');
            }}
          >
            Return to active selection
          </button>
        </p>
      )}
      {(failure || (unavailable && !view)) && (
        <p className={styles.banner} role="alert">
          {failure ?? 'The organization database is unavailable.'}{' '}
          <button onClick={retry}>Retry</button>
        </p>
      )}
      {!failure && !unavailable && !view && (
        <p className={styles.card} role="status">
          {loading || key
            ? 'Loading calendar…'
            : 'Select an ART, Team, PI and Sprint to view the calendar.'}
        </p>
      )}
      {view && (
        <>
          <section
            className={styles.card}
            aria-label={`${hours ? 'Dev hours' : 'Days off'} in ${view.iteration.name}`}
          >
            <div className={styles.toolbar}>
              <div
                className={styles.toggle}
                role="radiogroup"
                aria-label="Calendar view"
                onKeyDown={(event) => {
                  if (
                    ![
                      'ArrowLeft',
                      'ArrowRight',
                      'ArrowUp',
                      'ArrowDown',
                    ].includes(event.key)
                  )
                    return;
                  event.preventDefault();
                  setHours(!hours);
                  event.currentTarget
                    .querySelectorAll('button')
                    [hours ? 0 : 1]?.focus();
                }}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!hours}
                  tabIndex={hours ? -1 : 0}
                  onClick={() => setHours(false)}
                >
                  Days off
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={hours}
                  tabIndex={hours ? 0 : -1}
                  onClick={() => setHours(true)}
                >
                  Dev hours
                </button>
              </div>
              <span className={styles.instructions}>
                {view.readOnly
                  ? 'Inspect availability and capacity for this Sprint.'
                  : 'Select a person’s day to manage availability or overtime. Select a date to manage milestones.'}
              </span>
              <div className={styles.commitments}>
                <span
                  data-committed={view.commitments.pi.committed}
                  title={
                    view.commitments.pi.committedAt ??
                    'No PI commitment snapshot exists yet (PI Commitments arrive in F012). Capacity reflects live calendar edits.'
                  }
                >
                  <CommitmentLock committed={view.commitments.pi.committed} />
                  {view.commitments.pi.committed
                    ? 'PI committed'
                    : 'PI not started · capacity is live'}
                </span>
                <span
                  data-committed={view.commitments.sprint.committed}
                  title={
                    view.commitments.sprint.committedAt ??
                    'No Sprint commitment snapshot exists yet.'
                  }
                >
                  <CommitmentLock
                    committed={view.commitments.sprint.committed}
                  />
                  {view.commitments.sprint.committed
                    ? 'Sprint committed'
                    : 'Sprint not started'}
                </span>
              </div>
            </div>
            {advisory?.key === key && advisory.messages.length > 0 && (
              <p className={styles.banner} role="status">
                {advisory.messages.join(' ')}
              </p>
            )}
            <CalendarGrid
              view={view}
              hours={hours}
              openCell={(memberId, date) =>
                setEditor({ key, value: { kind: 'cell', memberId, date } })
              }
              openMilestone={(date) =>
                setEditor({ key, value: { kind: 'milestone', date } })
              }
            />
            <CalendarKey absenceTypes={view.absenceTypes} />
          </section>
          <CalendarTables
            key={key}
            view={view}
            mutate={mutate}
            openMilestone={(date) =>
              setEditor({ key, value: { kind: 'milestone', date } })
            }
          />
          {!view.readOnly && activeEditor?.kind === 'cell' && editingMember && (
            <DayEntryModal
              key={`${key}/${activeEditor.memberId}/${activeEditor.date}`}
              member={editingMember}
              initialDate={activeEditor.date}
              today={view.today}
              teamName={view.team.name}
              entryPoint="calendar"
              absenceTypes={view.absenceTypes}
              existingEntries={editingMember.dailyCells.find(
                (cell) => cell.date === activeEditor.date,
              )}
              mutate={mutate}
              onClose={() => setEditor(undefined)}
            />
          )}
          {!view.readOnly && activeEditor?.kind === 'milestone' && (
            <MilestoneModal
              key={`${key}/${activeEditor.date}`}
              view={view}
              date={activeEditor.date}
              mutate={mutate}
              close={() => setEditor(undefined)}
            />
          )}
        </>
      )}
    </div>
  );
}
