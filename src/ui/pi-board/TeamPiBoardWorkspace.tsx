'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { TeamPiBoardView, PiBoardBufferCard } from '@/domain/pi-board';
import { api, ApiRequestError } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { NewWorkItemModal } from '../work-items/NewWorkItemModal';
import { WorkItemModal } from '../work-items/WorkItemModal';
import { KumikoIcon } from '../icons/KumikoIcon';
import { BoardFiltersBar } from './BoardFiltersBar';
import { BoardLegendPopover } from './BoardLegendPopover';
import { BoardZoomBar } from './BoardZoomBar';
import { PlanChecksModal } from './PlanChecksModal';
import { PiBoardCanvas } from './PiBoardCanvas';
import { BufferDialog } from './BufferDialog';
import { BoardLinesDropdown, type LinesMode } from './BoardLinesDropdown';
import { AddDependencyDialog } from '../dependencies/AddDependencyDialog';
import { EditDependencyDialog } from '../dependencies/EditDependencyDialog';
import type { DependencyRef } from '../dependencies/types';
import s from './pi-board.module.css';
export type Write = (
  path: string,
  method: string,
  body?: object,
) => Promise<void>;
export function TeamPiBoardWorkspace() {
  const { selected, timeZone, loading, unavailable } = useOrganizationContext();
  const teamId = selected.team?.id,
    piId = selected.pi?.id;
  return (
    <section data-pi-board-viewport className={s.board}>
      {teamId && piId ? (
        <Board key={teamId + piId} teamId={teamId} piId={piId} tz={timeZone} />
      ) : (
        <>
          <h1>Team PI board</h1>
          <p>
            {loading
              ? 'Loading…'
              : unavailable
                ? 'Database unavailable'
                : 'Select a Team and PI to start planning.'}
          </p>
        </>
      )}
    </section>
  );
}
function Board({
  teamId,
  piId,
  tz,
}: {
  teamId: string;
  piId: string;
  tz: string;
}) {
  const [view, change] = useState('stories');
  const [revision, refresh] = useState(0);
  const [board, update] = useState<TeamPiBoardView>();
  const [error, fail] = useState('');
  const [saving, pending] = useState(false);
  const [loadedRevision, setLoadedRevision] = useState(0);
  const busy =
    saving || loadedRevision !== revision || (!!board && board.view !== view);
  const [filters, toggle] = useState(false);
  const [highlight, set] = useState<string[]>([]);
  const [modal, show] = useState<
    'create' | 'checks' | 'buffer' | 'dependency' | PiBoardBufferCard
  >();
  const [item, open] = useState<string>();
  const [dependency, edit] = useState<DependencyRef>();
  const [lines, setLines] = useState<LinesMode>('all');
  const [located, locate] = useState<string>();
  const [level, scale] = useState<number | null>(1);
  const [width, measure] = useState(0);
  const zoom =
    level ??
    Math.max(
      0.2,
      Math.min(1, (width - 44) / (530 * (board?.sprints.length || 1))),
    );
  const columnWidth = Math.max(
    530,
    (width - 44) / ((board?.sprints.length || 1) * zoom),
  );
  const [focused, mark] = useState<number>();
  const viewport = useRef<HTMLDivElement>(null);
  const ready = !!board;
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(() => measure(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ready]);
  const reload = () => refresh((n) => n + 1);
  const close = () => {
    show(undefined);
    fail('');
  };
  const boardUrl =
    '/api/pi-board?' + new URLSearchParams({ teamId, piId, view, tz });
  useEffect(() => {
    const a = new AbortController();
    api<TeamPiBoardView>(boardUrl, a.signal).then(
      (data) => {
        if (!a.signal.aborted) {
          update(data);
          setLoadedRevision(revision);
        }
      },
      (e) => {
        if (!a.signal.aborted) {
          fail(e.message);
          setLoadedRevision(revision);
        }
      },
    );
    return () => a.abort();
  }, [revision, boardUrl]);
  const write: Write = async (path, method, body) => {
    if (busy) return;
    pending(true);
    fail('');
    try {
      await api(
        (path.startsWith('/api/') ? '' : '/api/pi-board') +
          path +
          (path.includes('?') ? '&' : '?') +
          new URLSearchParams({ tz }),
        undefined,
        method,
        body,
      );
      close();
    } catch (e) {
      if (e instanceof ApiRequestError && [404, 409].includes(e.status))
        close();
      fail((e as Error).message);
    } finally {
      // Refresh the current context through the abortable read, keeping writes locked.
      reload();
      pending(false);
    }
  };
  function fit() {
    mark(undefined);
    scale(null);
    viewport.current?.scrollTo(0, 0);
  }
  function locateCard(id: string) {
    mark(undefined);
    scale(1);
    locate(id);
    // Wait for the 100% zoom to render before scrolling the card into view.
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        viewport.current
          ?.querySelector(`.react-flow__node[data-id="${id}"]`)
          ?.scrollIntoView({ block: 'center', inline: 'center' }),
      ),
    );
  }
  function center(i: number) {
    scale(1);
    requestAnimationFrame(() => {
      const el = viewport.current;
      if (el) el.scrollLeft = (i + 0.5) * 530 - (el.clientWidth - 44) / 2;
    });
  }
  if (!board)
    return (
      <>
        <h1>Team PI board</h1>
        {error ? (
          <p role="alert">
            {error} <button onClick={reload}>Retry</button>
          </p>
        ) : (
          <p>Loading board…</p>
        )}
      </>
    );
  const count = board.planChecks.length;
  const buffer = modal === 'buffer' || typeof modal === 'object';
  return (
    <>
      <div className={s.title}>
        <h1>Team PI board</h1>
        <button
          aria-label={'Plan checks · ' + count}
          onClick={() => show('checks')}
        >
          <KumikoIcon name={count ? 'warning' : 'check'} color="#2e7d46" />
          {count || ''}
        </button>
        {board.view === 'stories' && (
          <BoardLinesDropdown value={lines} change={setLines} />
        )}
        <button aria-expanded={filters} onClick={() => toggle(!filters)}>
          <KumikoIcon name="filter" size={16} /> Filters
        </button>
        <button popoverTarget="legend">
          <KumikoIcon name="legend" size={16} />
          Legend
        </button>
        <BoardLegendPopover board={board} />
        <button
          className={s.primary + ' ' + s.addButton}
          popoverTarget="add-menu"
          aria-haspopup="menu"
        >
          + New <KumikoIcon name="chevron" size={16} />
        </button>
        <div
          id="add-menu"
          popover="auto"
          role="menu"
          aria-label="New"
          className={s.pop + ' ' + s.menu + ' ' + s.addMenu}
        >
          <button
            role="menuitem"
            popoverTarget="add-menu"
            popoverTargetAction="hide"
            onClick={() => show('create')}
          >
            <KumikoIcon name="work-item" size={18} />
            Work item
          </button>
          <button
            role="menuitem"
            popoverTarget="add-menu"
            popoverTargetAction="hide"
            disabled={!board.sprints.length}
            title={
              board.sprints.length ? undefined : 'Add Sprints to this PI first'
            }
            onClick={() => show('buffer')}
          >
            <KumikoIcon name="commit-buffer" size={18} />
            Buffer
          </button>
          <button
            role="menuitem"
            popoverTarget="add-menu"
            popoverTargetAction="hide"
            disabled={board.view !== 'stories'}
            title={
              board.view === 'stories'
                ? undefined
                : 'Switch to the Stories view to add a dependency'
            }
            onClick={() => show('dependency')}
          >
            <KumikoIcon name="dependency" size={18} />
            Dependency
          </button>
        </div>
      </div>
      {filters && (
        <BoardFiltersBar
          board={board}
          change={change}
          highlight={highlight}
          set={set}
        />
      )}
      {board.view === 'features' && (
        <Link href="/projects">
          {board.unscheduledFeatureCount} unscheduled Features
        </Link>
      )}
      {error && !buffer && (
        <div role="alert">
          {error} <button onClick={() => fail('')}>Dismiss</button>
        </div>
      )}
      {board.sprints.length > 0 && !board.lanes.some((l) => l.projectId) && (
        <p className={s.notice}>
          No participating Projects.{' '}
          <Link href="/projects">Projects &amp; features</Link>
        </p>
      )}
      <div className={s.scroll} ref={viewport} aria-busy={busy}>
        {board.sprints.length ? (
          <PiBoardCanvas
            key={board.view}
            board={board}
            zoom={zoom}
            columnWidth={columnWidth}
            highlight={highlight}
            busy={busy}
            write={write}
            refresh={reload}
            open={open}
            edit={show}
            editDependency={edit}
            lines={lines}
            located={located}
            clearLocated={() => locate(undefined)}
            focused={focused}
            focus={(i) => {
              if (focused === i) return fit();
              mark(i);
              center(i);
            }}
          />
        ) : (
          <p>
            No Sprints in this PI.{' '}
            <Link href="/settings/organization/iterations">
              Settings → Iterations
            </Link>
          </p>
        )}
      </div>
      {board.sprints.length > 0 && (
        <BoardZoomBar
          zoom={zoom}
          set={(z) => {
            mark(undefined);
            scale(z);
          }}
          fit={fit}
        />
      )}
      {modal === 'checks' && (
        <PlanChecksModal
          board={board}
          close={close}
          locate={(i) => {
            mark(undefined);
            locate(undefined);
            center(i);
          }}
          locateCard={locateCard}
        />
      )}
      {buffer && (
        <BufferDialog
          board={board}
          card={typeof modal === 'object' ? modal : undefined}
          close={close}
          write={write}
          error={error}
          busy={busy}
        />
      )}
      {item && (
        <WorkItemModal
          workItemId={item}
          onClose={() => open(undefined)}
          onMutated={reload}
        />
      )}
      {modal === 'dependency' && (
        <AddDependencyDialog
          trainId={board.team.trainId}
          scope={{ teamId, piId }}
          close={close}
          saved={() => {
            close();
            reload();
          }}
        />
      )}
      {dependency && (
        <EditDependencyDialog
          dependency={dependency}
          close={() => edit(undefined)}
          saved={reload}
        />
      )}
      {modal === 'create' && (
        <NewWorkItemModal
          teamId={teamId}
          piId={piId}
          trainId={board.team.trainId}
          close={close}
          created={(_, another) => {
            reload();
            if (!another) close();
          }}
        />
      )}
    </>
  );
}
