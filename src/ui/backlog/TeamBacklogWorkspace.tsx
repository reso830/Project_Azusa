'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import type {
  BacklogFilterOptions,
  BacklogRow,
  BacklogSection,
  TeamBacklogView,
  MoveBacklogItemResult,
} from '@/domain/backlog';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { api, ApiRequestError } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { NewWorkItemModal } from '../work-items/NewWorkItemModal';
import { WorkItemModal } from '../work-items/WorkItemModal';
import { BacklogFilterBar, emptyBacklogFilters } from './BacklogFilterBar';
import { BacklogSectionCard } from './BacklogSectionCard';
import {
  anchorPlacement,
  canMoveBetweenSections,
  type MoveBacklogRow,
} from './BacklogMoveMenu';
import styles from './backlog.module.css';

const emptyOptions: BacklogFilterOptions = {
  features: [],
  owners: [],
  states: [],
};
const detectCollision: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (container) => container.data.current?.row,
      ),
    });
  }
  const hits = pointerWithin(args);
  const rows = hits.filter(
    ({ id }) =>
      args.droppableContainers.find((container) => container.id === id)?.data
        .current?.row,
  );
  return rows.length ? rows : hits;
};

export function TeamBacklogWorkspace() {
  const { selected, loading, unavailable, timeZone } = useOrganizationContext();
  const teamId = selected.team?.id;
  const piId = selected.pi?.id;
  return (
    <BacklogView
      key={`${teamId ?? ''}:${piId ?? ''}`}
      teamId={teamId}
      piId={piId}
      trainId={selected.train?.id}
      timeZone={timeZone}
      contextLoading={loading}
      contextUnavailable={unavailable}
    />
  );
}

function BacklogView({
  teamId,
  piId,
  trainId,
  timeZone,
  contextLoading,
  contextUnavailable,
}: {
  teamId?: string;
  piId?: string;
  trainId?: string;
  timeZone: string;
  contextLoading: boolean;
  contextUnavailable: boolean;
}) {
  const [filters, setFilters] = useState(emptyBacklogFilters);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const [result, setResult] = useState<{
    query: string;
    revision: number;
    view: TeamBacklogView;
  }>();
  const [loadFailure, setLoadFailure] = useState<{
    query: string;
    revision: number;
    message: string;
  }>();
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string>();
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const params = new URLSearchParams({ teamId: teamId ?? '', tz: timeZone });
  if (piId) params.set('piId', piId);
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(key, String(value).trim());
  const query = params.toString();

  useEffect(() => {
    if (!teamId || contextLoading) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api<TeamBacklogView>(
        `/api/backlog?${query}`,
        controller.signal,
      ).then(
        (view) => {
          if (!controller.signal.aborted) {
            setResult({ query, revision, view });
            setLoadFailure(undefined);
          }
        },
        (cause: unknown) => {
          if (!controller.signal.aborted)
            setLoadFailure({
              query,
              revision,
              message:
                cause instanceof Error
                  ? cause.message
                  : 'Unable to load Team backlog.',
            });
        },
      );
    }, 100);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [teamId, contextLoading, query, revision]);

  const view = result?.view;
  const loadError =
    loadFailure?.query === query && loadFailure.revision === revision
      ? loadFailure.message
      : '';
  const waiting = Boolean(
    teamId &&
    (!view || result?.query !== query || result?.revision !== revision),
  );
  const disabled = busy || waiting || Boolean(loadError);
  const sections = view?.sections ?? [];
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const findItem = (id: string) =>
    sections.flatMap(({ items }) => items).find((item) => item.id === id);
  const getSection = (id: string) =>
    sections.find((section) => section.items.some((item) => item.id === id));

  function moveError(item: BacklogRow, source: BacklogSection) {
    return item.state.slug === 'closed'
      ? 'Reopen the work item before changing its Sprint.'
      : source.isSprintStarted
        ? 'This Sprint has started. Use Team Sprint replanning to change its scope.'
        : 'This Sprint cannot accept incoming work items.';
  }

  const onMove: MoveBacklogRow = async (item, destination, placement) => {
    if (!teamId || writing.current || disabled) return;
    const source = getSection(item.id);
    if (!source) return;
    if (!canMoveBetweenSections(item, source, destination)) {
      setError(moveError(item, source));
      return;
    }
    writing.current = true;
    setBusy(true);
    setError('');
    setWarning('');
    setNotice('');
    try {
      const moved = await api<MoveBacklogItemResult>(
        '/api/backlog/move',
        undefined,
        'POST',
        {
          workItemId: item.id,
          teamId,
          piId: piId ?? null,
          tz: timeZone,
          expectedMutationVersion: item.mutationVersion,
          targetSprintId: destination.sprintId,
          placement,
        },
      );
      setWarning(
        moved.advisoryWarnings.map(({ message }) => message).join(' '),
      );
      setNotice(
        `${item.workItemKey} ${source.key === destination.key ? 'reordered' : `moved to ${destination.name}`}.`,
      );
      refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'The move could not be saved.',
      );
      if (cause instanceof ApiRequestError && [404, 409].includes(cause.status))
        refresh();
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };

  function dragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const item = findItem(String(active.id));
    const source = getSection(String(active.id));
    const destination = sections.find(
      ({ key }) => key === over.data.current?.sectionKey,
    );
    if (!item || !source || !destination) return;
    if (!canMoveBetweenSections(item, source, destination)) {
      setError(moveError(item, source));
      return;
    }
    const target = findItem(String(over.id));
    if (!target) {
      onMove(item, destination, { mode: 'end' });
      return;
    }
    const activeBox = active.rect.current.translated;
    const after =
      source.key === destination.key
        ? source.items.findIndex(({ id }) => id === item.id) <
          source.items.findIndex(({ id }) => id === target.id)
        : Boolean(
            activeBox &&
            activeBox.top + activeBox.height / 2 >
              over.rect.top + over.rect.height / 2,
          );
    onMove(
      item,
      destination,
      anchorPlacement(after ? 'after' : 'before', target),
    );
  }

  return (
    <section className={styles.workspace} aria-labelledby="backlog-title">
      <header className={styles.heading}>
        <h1 id="backlog-title">
          <GlossaryTerm termId="team-backlog">Team backlog</GlossaryTerm>
        </h1>
        <button
          type="button"
          className={styles.primary}
          disabled={!teamId || contextLoading}
          onClick={() => {
            setNotice('');
            setCreating(true);
          }}
        >
          + Work item
        </button>
      </header>
      <BacklogFilterBar
        filters={filters}
        options={view?.filterOptions ?? emptyOptions}
        onChange={setFilters}
      />
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {warning && (
        <p role="status" className={styles.warning}>
          {warning}
        </p>
      )}
      {notice && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}
      {loadError && (
        <p role="alert" className={styles.error}>
          {loadError}{' '}
          <button type="button" onClick={refresh}>
            Retry
          </button>
        </p>
      )}
      {!teamId && !contextLoading && (
        <p className={styles.section}>
          {contextUnavailable ? (
            'Team context is unavailable.'
          ) : (
            <>
              Create or select a Team to get started.{' '}
              <Link href="/settings/organization/arts-and-teams">
                Open Settings
              </Link>
            </>
          )}
        </p>
      )}
      {(contextLoading || (!view && waiting)) && !loadError && (
        <p role="status">Loading Team backlog…</p>
      )}
      {view && (
        <DndContext
          sensors={sensors}
          collisionDetection={detectCollision}
          onDragEnd={dragEnd}
          accessibility={{
            announcements: {
              onDragStart: ({ active }) =>
                `Picked up ${findItem(String(active.id))?.workItemKey ?? 'work item'}.`,
              onDragOver: ({ over }) =>
                over
                  ? `Over ${findItem(String(over.id))?.workItemKey ?? sections.find(({ key }) => key === over.data.current?.sectionKey)?.name ?? 'section'}.`
                  : 'Outside a section.',
              onDragEnd: () => 'Drag ended.',
              onDragCancel: () => 'Drag cancelled.',
            },
          }}
        >
          <div className={styles.sections} aria-busy={disabled}>
            {sections.map((section) => (
              <BacklogSectionCard
                key={section.key}
                section={section}
                sections={sections}
                filtered={view.hasActiveFilters}
                disabled={disabled}
                onOpen={setOpen}
                onMove={onMove}
              />
            ))}
          </div>
        </DndContext>
      )}
      {creating && (
        <NewWorkItemModal
          trainId={trainId}
          close={() => setCreating(false)}
          created={(item, another) => {
            setNotice(`${item.workItemKey} created.`);
            refresh();
            if (!another) {
              setCreating(false);
              setOpen(item.id);
            }
          }}
        />
      )}
      {open && (
        <WorkItemModal
          workItemId={open}
          onMutated={refresh}
          onClose={() => {
            setOpen(undefined);
            refresh();
          }}
        />
      )}
    </section>
  );
}
