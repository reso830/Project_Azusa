'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PiBriefView } from '@/domain/pi-brief';
import { api } from '../organization/controls';
import { RegistryToast } from '../registry/RegistryToast';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { CapacityBriefCard } from './CapacityBriefCard';
import { ConfidenceVoteCard } from './ConfidenceVoteCard';
import { DependenciesBriefCard } from './DependenciesBriefCard';
import { FeaturesThisPiCard } from './FeaturesThisPiCard';
import { PiObjectivesCard } from './PiObjectivesCard';
import { RisksCard } from './RisksCard';
import s from './pi-brief.module.css';

export function PiBriefWorkspace() {
  const { selected, loading, unavailable, refresh, timeZone } =
    useOrganizationContext();
  const teamId = selected.team?.id;
  const piId = selected.pi?.id;
  return (
    <div className={s.workspace}>
      <h1>Team PI brief</h1>
      {teamId && piId ? (
        // A new Team or PI starts again, so no draft or row carries over.
        <Brief key={`${teamId}:${piId}`} {...{ teamId, piId, timeZone }} />
      ) : loading ? (
        <Skeleton />
      ) : unavailable ? (
        <div className={s.notice} role="alert">
          The organization database is unavailable.
          <button type="button" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      ) : (
        <div className={s.notice}>
          Select a Team and PI to view the brief.{' '}
          <Link href="/settings/organization/arts-and-teams">
            Manage ARTs and teams in Settings →
          </Link>
        </div>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading Team PI brief…">
      <div className={s.rows} aria-hidden="true">
        {['first', 'second', 'third'].map((row) => (
          <div key={row} className={s.row}>
            <div className={s.skeleton} />
            <div className={s.skeleton} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Brief({
  teamId,
  piId,
  timeZone,
}: {
  teamId: string;
  piId: string;
  timeZone: string;
}) {
  const [view, setView] = useState<PiBriefView>();
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<{ message: string; key?: string }>();
  const dismiss = useCallback(() => setToast(undefined), []);
  const pending = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const next = await api<PiBriefView>(
        '/api/pi-brief?' + new URLSearchParams({ teamId, piId, tz: timeZone }),
        controller.signal,
      );
      controller.signal.throwIfAborted();
      setView(next);
      setError(undefined);
      return next;
    } catch (cause) {
      if (!controller.signal.aborted) setError((cause as Error).message);
      throw cause;
    }
  }, [teamId, piId, timeZone]);
  useEffect(() => {
    // The error is shown from state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload().catch(() => {});
    return () => pending.current?.abort();
  }, [reload]);

  const failure = error && (
    <div className={s.notice} role="alert">
      {error}
      <button
        type="button"
        onClick={() => {
          setError(undefined);
          reload().catch(() => {});
        }}
      >
        Retry
      </button>
    </div>
  );
  if (!view) return failure || <Skeleton />;
  const card = {
    view,
    reload,
    saved: (message: string, key?: string) => {
      setToast({ message, key });
      reload().catch(() => {});
    },
  };
  return (
    <>
      {failure}
      {view.context.readOnly && (
        <div className={s.notice} role="status">
          Viewing archived {view.context.team.name} · {view.context.pi.name}{' '}
          (read-only)
        </div>
      )}
      <div className={s.rows}>
        <div className={s.row}>
          <PiObjectivesCard {...card} />
          <ConfidenceVoteCard {...card} />
        </div>
        <div className={s.row}>
          <FeaturesThisPiCard features={view.features} />
          <CapacityBriefCard capacity={view.capacity} />
        </div>
        <div className={s.row}>
          <DependenciesBriefCard {...card} />
          <RisksCard {...card} />
        </div>
      </div>
      {toast && <RegistryToast toast={toast} dismiss={dismiss} />}
    </>
  );
}
