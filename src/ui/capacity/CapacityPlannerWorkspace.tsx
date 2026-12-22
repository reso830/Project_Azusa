'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CapacityViewQuerySchema } from '../../domain/capacity/schemas';
import type { TeamPiCapacityView } from '../../domain/capacity/types';
import { useOrganizationContext } from '../shell/OrganizationContext';
import type { CalendarMutation, CalendarView } from '../calendar/CalendarGrid';
import { DayEntryModal } from '../calendar/DayEntryModal';
import { PiVelocityField } from './CapacitySummaryHeader';
import { MemberCapacityTable } from './MemberCapacityTable';
import { TeamAllocationMatrix } from './TeamAllocationMatrix';
import styles from './capacity.module.css';

type LoadResult =
  | { key: string; revision: number; view: TeamPiCapacityView }
  | { key: string; revision: number; error: string };
export type CapacityMutation = (
  path: string,
  method: 'PATCH' | 'PUT' | 'POST' | 'DELETE',
  body?: object,
) => Promise<boolean>;

async function responseError(response: Response) {
  const payload = await response.json().catch(() => null);
  const detail = payload?.error?.details?.[0]?.message;
  if (typeof detail === 'string') return detail;
  return typeof payload?.error?.message === 'string'
    ? payload.error.message
    : 'Capacity could not be loaded or saved.';
}

export function CapacityPlannerWorkspace() {
  const router = useRouter();
  const search = useSearchParams();
  const { selected, timeZone, loading, unavailable, refresh, setSelection } =
    useOrganizationContext();
  const [result, setResult] = useState<LoadResult>();
  const [revision, setRevision] = useState(0);
  const [dismissed, setDismissed] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [expanded, setExpanded] = useState<{ key: string; column: string }>();
  const [saveError, setSaveError] = useState<{
    key: string;
    message: string;
  }>();
  const [saving, setSaving] = useState(false);
  const [dayEntry, setDayEntry] = useState<{
    key: string;
    calendar: CalendarView;
  }>();
  const [velocityEditorKey, setVelocityEditorKey] = useState<string>();
  const pending = useRef(false);
  const entry = useRef<{ query: string; header: string }>(undefined);
  const raw = search.toString();
  const linked =
    raw !== dismissed && (search.has('teamId') || search.has('piId'));
  const parsed = CapacityViewQuerySchema.safeParse({
    teamId: search.get('teamId'),
    piId: search.get('piId'),
  });
  const linkValid =
    parsed.success &&
    search.getAll('teamId').length === 1 &&
    search.getAll('piId').length === 1;
  const linkedTeam = linked && linkValid ? parsed.data.teamId : undefined;
  const linkedPi = linked && linkValid ? parsed.data.piId : undefined;
  const teamId = linkedTeam ?? selected.team?.id;
  const piId = linkedPi ?? selected.pi?.id;
  const header = `${selected.team?.id ?? ''}/${selected.pi?.id ?? ''}`;
  const key = teamId && piId ? `${teamId}/${piId}` : '';
  const current = result?.key === key ? result : undefined;
  const view = current && 'view' in current ? current.view : undefined;
  const error = current && 'error' in current ? current.error : undefined;

  useEffect(() => {
    if (!linked) {
      entry.current = undefined;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Allow the same deep link to be used after the router clears it.
      if (!raw && dismissed) setDismissed('');
      return;
    }
    if (loading) return;
    const clear = (notice: boolean) => {
      setDismissed(raw);
      if (notice) setInvalid(true);
      router.replace('/capacity');
    };
    if (!linkedTeam || !linkedPi) return clear(true);
    if (entry.current?.query !== raw) entry.current = { query: raw, header };
    if (entry.current.header !== header) return clear(false);
    if (
      view &&
      !view.readOnly &&
      setSelection({ teamId: linkedTeam, piId: linkedPi })
    )
      clear(false);
  }, [
    dismissed,
    header,
    linked,
    linkedPi,
    linkedTeam,
    loading,
    raw,
    router,
    setSelection,
    view,
  ]);

  useEffect(() => {
    if (!teamId || !piId || loading || (linked && !linkValid)) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ teamId, piId, tz: timeZone });
    async function load() {
      try {
        const response = await fetch(`/api/capacity?${query}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) {
          if (
            linked &&
            [400, 404, 409].includes(response.status) &&
            !controller.signal.aborted
          ) {
            setInvalid(true);
            setDismissed(raw);
            router.replace('/capacity');
            return;
          }
          throw new Error(await responseError(response));
        }
        const data = (await response.json()) as TeamPiCapacityView;
        if (!controller.signal.aborted)
          setResult({ key, revision, view: data });
      } catch (cause) {
        if (!controller.signal.aborted)
          setResult({
            key,
            revision,
            error:
              cause instanceof Error
                ? cause.message
                : 'Capacity could not be loaded.',
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [
    key,
    linked,
    linkValid,
    loading,
    piId,
    raw,
    revision,
    router,
    teamId,
    timeZone,
  ]);

  async function write(
    url: string,
    method: Parameters<CapacityMutation>[1],
    body?: object,
  ) {
    if (
      !view ||
      view.readOnly ||
      current?.revision !== revision ||
      pending.current
    )
      return false;
    pending.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      const response = await fetch(url, {
        method,
        ...(body && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setRevision((prior) => prior + 1);
      return true;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  const mutate: CapacityMutation = async (path, method, body) => {
    try {
      return await write(
        path.startsWith('/api/') ? path : `/api/capacity/${path}`,
        method,
        body,
      );
    } catch (cause) {
      setSaveError({
        key,
        message:
          cause instanceof Error
            ? cause.message
            : 'Capacity could not be saved.',
      });
      return false;
    }
  };
  const mutateDay: CalendarMutation = (path, method, body) =>
    write(`/api/calendar/${path}`, method, body);
  const targetSprint =
    view?.iterations.find(
      ({ iterationId }) => iterationId === selected.iteration?.id,
    ) ??
    view?.iterations.find(({ isCurrent }) => isCurrent) ??
    view?.iterations[0];
  async function openDayEntry() {
    if (!teamId || !piId || !targetSprint || pending.current) return;
    pending.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      const query = new URLSearchParams({
        teamId,
        piId,
        iterationId: targetSprint.iterationId,
      });
      const response = await fetch(`/api/calendar?${query}`, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(await responseError(response));
      const calendar = (await response.json()) as CalendarView;
      if (
        !calendar.members.some(({ dailyCells }) =>
          dailyCells.some(({ assigned }) => assigned),
        )
      )
        throw new Error('There are no assigned Members in this Sprint.');
      setDayEntry({ key, calendar });
    } catch (error) {
      setSaveError({
        key,
        message:
          error instanceof Error
            ? error.message
            : 'Day entry could not be opened.',
      });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  const calendar = dayEntry?.key === key ? dayEntry.calendar : undefined;
  const dayMembers = calendar?.members.filter(({ dailyCells }) =>
    dailyCells.some(({ assigned }) => assigned),
  );
  const column = expanded?.key === key ? expanded.column : undefined;
  const busy = saving || current?.revision !== revision;
  const mutationError = saveError?.key === key ? saveError.message : undefined;
  const editingVelocity = velocityEditorKey === key;
  const loadError =
    error ??
    (unavailable && !view
      ? 'The organization database is unavailable.'
      : undefined);

  return (
    <div className={styles.workspace}>
      <div className={styles.titleRow}>
        <h1>Capacity planner</h1>
        <div className={styles.titleControls}>
          {view && (
            <PiVelocityField
              key={`velocity:${key}`}
              view={view}
              busy={busy}
              mutate={mutate}
              mutationError={mutationError}
              editingVelocity={editingVelocity}
              onEditorChange={(open) => {
                setSaveError(undefined);
                setVelocityEditorKey(open ? key : undefined);
              }}
            />
          )}
          {view && (
            <div
              className={styles.mode}
              role="group"
              aria-label="Deduction mode"
            >
              <span>Deduction mode</span>
              {(['fixed_hours', 'percent'] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  aria-describedby="deduction-mode-hint"
                  aria-pressed={view.team.deductionMode === mode}
                  disabled={busy || view.readOnly}
                  onClick={() =>
                    void mutate('team-settings', 'PATCH', {
                      teamId: view.team.id,
                      deductionMode: mode,
                    })
                  }
                >
                  {mode === 'fixed_hours' ? 'Fixed hours' : '% of available'}
                </button>
              ))}
              <div
                role="tooltip"
                id="deduction-mode-hint"
                className={styles.modeHint}
              >
                Team default for subsequent bulk actions. Existing PI deductions
                stay unchanged.
              </div>
            </div>
          )}
          {view && !view.readOnly && targetSprint && (
            <button
              type="button"
              className={styles.primary}
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) void openDayEntry();
              }}
            >
              + Day off
            </button>
          )}
        </div>
      </div>
      {invalid && (
        <div className={styles.notice} role="status">
          Link could not be opened — showing current selection
          <button
            className={styles.secondary}
            onClick={() => setInvalid(false)}
          >
            Dismiss
          </button>
        </div>
      )}
      {mutationError && !editingVelocity && (
        <div className={styles.notice} role="alert">
          {mutationError}
        </div>
      )}
      {loadError && (
        <div className={styles.notice} role="alert">
          {loadError}
          <button
            className={styles.secondary}
            onClick={() => {
              setResult(undefined);
              setRevision((prior) => prior + 1);
              void refresh();
            }}
          >
            Retry
          </button>
        </div>
      )}
      {!loadError && !view && (loading || !!key) && (
        <p role="status">Loading capacity…</p>
      )}
      {!loadError && !view && !loading && !key && (
        <div className={styles.notice}>
          Select a Team and PI to view capacity.{' '}
          <Link href="/settings/organization/arts-and-teams">
            Manage ARTs and teams in Settings →
          </Link>
        </div>
      )}
      {view?.readOnly && (
        <div className={styles.notice} role="status">
          Viewing archived {view.team.name} · {view.pi.name} (read-only)
          <button
            className={styles.secondary}
            onClick={() => {
              setDismissed(raw);
              router.replace('/capacity');
            }}
          >
            Return to active selection
          </button>
        </div>
      )}
      {view && (
        <>
          {view.needsGeneralWorkReview && (
            <div className={styles.notice} role="status">
              Review General Work for this PI. Ceremonies and meetings are
              visible on the Team calendar and no longer deducted separately.
              {!view.readOnly && (
                <button
                  type="button"
                  className={styles.secondary}
                  disabled={busy}
                  onClick={() =>
                    void mutate('review-acknowledge', 'POST', {
                      teamId: view.team.id,
                      piId: view.pi.id,
                    })
                  }
                >
                  Reviewed
                </button>
              )}
            </div>
          )}

          {!view.iterations.length && (
            <div className={styles.notice}>
              This PI has no Iterations.{' '}
              <Link href="/settings/organization/iterations">
                Manage Iterations in Settings →
              </Link>
            </div>
          )}
          <TeamAllocationMatrix
            key={key}
            view={view}
            expanded={column}
            busy={busy}
            mutate={mutate}
          />
          <MemberCapacityTable
            key={`members:${key}`}
            view={view}
            expanded={column}
            busy={busy}
            mutate={mutate}
            onExpand={(next) =>
              setExpanded({ key, column: next === column ? '' : next })
            }
          />
          {calendar && dayMembers?.[0] && !view.readOnly && (
            <DayEntryModal
              member={dayMembers[0]}
              memberOptions={dayMembers}
              teamName={view.team.name}
              initialDate={
                calendar.days.find(
                  ({ date, isWeekend }) => !isWeekend && date >= calendar.today,
                )?.date ?? calendar.iteration.scheduledStartDate
              }
              today={calendar.today}
              entryPoint="capacity"
              absenceTypes={calendar.absenceTypes}
              mutate={mutateDay}
              onClose={() => setDayEntry(undefined)}
            />
          )}
        </>
      )}
    </div>
  );
}
