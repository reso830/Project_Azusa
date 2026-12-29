import { useEffect, useRef, useState } from 'react';
import { getTransitiveChain } from '@/domain/dependencies/graph';
import { ReactFlow, ViewportPortal, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  classifyBoardDrop,
  classifyBoardGeometryX,
  clampLaneRelativeY,
  type TeamPiBoardView,
  type PiBoardBufferCard,
  type PiBoardWorkItemCard,
} from '@/domain/pi-board';
import {
  findNearestAnchor,
  routeDependencyConnectors,
} from './dependency-routing';
import { CrossTeamMirrorCard } from './CrossTeamMirrorCard';
import { ExternalTrackerCard } from './ExternalTrackerCard';
import {
  BoardAddDependencyConfirmDialog,
  type Party,
} from './BoardAddDependencyConfirmDialog';
import type { DependencyRef } from '../dependencies/types';
import type { LinesMode } from './BoardLinesDropdown';
import { WorkItemBoardCard } from './WorkItemBoardCard';
import { BufferBoardCard } from './BufferBoardCard';
import { FeatureSpanBar } from './FeatureSpanBar';
import { ProjectLaneColumn } from './ProjectLaneColumn';
import { SprintHeaderRow } from './SprintHeaderRow';
import { BoardDropConfirmDialog, type Drop } from './BoardDropConfirmDialog';
import type { Write } from './TeamPiBoardWorkspace';
import s from './pi-board.module.css';
type Point = { x: number; y: number };
type Preview = {
  id: string;
  position: Point;
  stretch?: boolean;
  blocked?: string;
  blockedLane?: { top: number; height: number };
  drop?: Drop;
  placement?: object;
  move?: { path: string; body: object };
};
type Rect = Point & { width: number; height: number };
const ANCHORS = [
  [0.25, 0],
  [0.5, 0],
  [0.75, 0],
  [0.25, 1],
  [0.5, 1],
  [0.75, 1],
  [0, 0.5],
  [1, 0.5],
] as const;
const STROKES = {
  late: ['#D9443A', 2.25, undefined],
  cross_scope: ['#3F3C37', 1.75, '5 4'],
  same_feature: [undefined, 2, undefined],
} as const;
const inside = (p: Point, r?: Rect) =>
  !!r &&
  p.x >= r.x &&
  p.x <= r.x + r.width &&
  p.y >= r.y &&
  p.y <= r.y + r.height;
const card = (c: PiBoardWorkItemCard): Party => ({
  id: c.id,
  type: 'work_item',
  key: c.workItemKey,
  title: c.title,
  feature: c,
  sprintIndex: c.sprintIndex,
});
export function PiBoardCanvas({
  board: b,
  zoom,
  columnWidth,
  focused,
  focus,
  highlight,
  open,
  edit,
  editDependency,
  lines,
  located,
  clearLocated,
  write,
  refresh,
  busy,
}: {
  board: TeamPiBoardView;
  zoom: number;
  columnWidth: number;
  focused?: number;
  focus: (i: number) => void;
  highlight: string[];
  open: (id: string) => void;
  edit: (c: PiBoardBufferCard) => void;
  editDependency: (dependency: DependencyRef) => void;
  lines: LinesMode;
  located?: string;
  clearLocated: () => void;
  write: Write;
  refresh: () => void;
  busy: boolean;
}) {
  const [drag, set] = useState<Preview>();
  const [selected, select] = useState<string>();
  const [link, draw] = useState<{
    start: Point;
    end: Point;
    target?: string;
  }>();
  const [confirm, ask] = useState<{ from: Party; to: Party }>();
  const stopDrawing = useRef<() => void>(undefined);
  useEffect(() => () => stopDrawing.current?.(), []);
  const dragEnded = useRef(-1e9);
  const linePress = useRef<Point | null>(null);
  // A dropped card can overlap another card. Keep its drag handle reachable.
  const [front, bringForward] = useState<string>();
  const startPosition = useRef<Point | null>(null);
  function moved(position: Point) {
    const start = startPosition.current;
    if (
      start &&
      Math.hypot(position.x - start.x, position.y - start.y) * zoom < 4
    )
      return false;
    startPosition.current = null;
    return true;
  }
  const [resize, size] = useState<{ key: string; height: number }>();
  const scope = { teamId: b.team.id, piId: b.pi.id };
  let height = 0;
  const lanes: (TeamPiBoardView['lanes'][number] & { top: number })[] = [];
  for (const l of b.lanes) {
    const top = height;
    const effectiveHeightPx =
      resize?.key === l.laneKey ? resize.height : l.effectiveHeightPx;
    height += effectiveHeightPx;
    lanes.push({ ...l, top, effectiveHeightPx });
  }
  const width = b.sprints.length * columnWidth;
  // Expand only the space where a card fits fully inside a column. Keep
  // fence overlaps pixel-for-pixel so Stretch thresholds stay unchanged.
  function mapX(x: number, from: number, to: number) {
    const index = Math.floor(x / from);
    const offset = x - index * from;
    const free = from - 232;
    return (
      index * to +
      (offset >= free ? offset + to - from : (offset * (to - 232)) / free)
    );
  }
  const displayX = (x: number) => mapX(x, 530, columnWidth);
  const lane = (key: string) => lanes.find((l) => l.laneKey === key)!;
  const nodes: Node[] = [];
  const rects = new Map<string, Rect>();
  const parties = new Map<string, Party>();
  const stories = b.view === 'stories';
  const edges = b.dependencyLines.map((l) => ({
    id: l.id,
    fromWorkItemId: l.fromNodeId,
    toWorkItemId: l.toNodeId,
  }));
  const chain =
    stories && lines === 'card' && selected
      ? getTransitiveChain(selected, edges)
      : null;
  function add(
    id: string,
    origin: Point,
    label: React.ReactNode,
    w: number,
    h: number,
    feature?: string | null,
    party?: Party,
  ) {
    const active = drag?.id === id;
    const position = active ? drag.position : origin;
    rects.set(id, { ...position, width: w, height: h });
    if (party) parties.set(id, party);
    const ring =
      (chain && id === selected) || id === located || id === link?.target;
    nodes.push({
      id,
      position,
      data: {
        label: party ? (
          <>
            {label}
            {ANCHORS.map(([fx, fy]) => (
              <span
                key={fx + '-' + fy}
                aria-hidden="true"
                className={s.anchor + ' nodrag'}
                style={{ left: fx * 100 + '%', top: fy * 100 + '%' }}
                onPointerDown={(e) =>
                  // eslint-disable-next-line react-hooks/refs -- Only read when a pointer goes down.
                  begin(e, party, {
                    x: position.x + fx * w,
                    y: position.y + fy * h,
                  })
                }
              />
            ))}
          </>
        ) : (
          label
        ),
      },
      type: 'default',
      measured: { width: w, height: h },
      className: s.node + (id === link?.target ? ' ' + s.target : ''),
      style: {
        width: w,
        height: h,
        opacity:
          (highlight.length && !highlight.includes(feature ?? '')) ||
          (chain && !chain.nodeIds.has(id))
            ? 0.35
            : 1,
        outline: ring ? '2px solid #E07F24' : undefined,
        outlineOffset: 2,
        boxShadow: active ? '0 8px 25px #0003' : undefined,
        cursor: active && drag.blocked ? 'not-allowed' : undefined,
      },
      zIndex: active ? 10 : front === id ? 2 : 1,
      connectable: false,
      selectable: false,
    });
  }
  function begin(e: React.PointerEvent, from: Party, start: Point) {
    if (busy) return;
    e.stopPropagation();
    e.preventDefault();
    stopDrawing.current?.();
    const box = e.currentTarget
      .closest('.' + s.canvas)!
      .getBoundingClientRect();
    let target: string | undefined;
    // An outside party can be either end; a mirror is only ever a predecessor.
    const targets = [
      ...b.workItems,
      ...(from.type === 'work_item' ? b.externalTrackers : []),
    ].filter((c) => c.id !== from.id);
    const move = (ev: PointerEvent) => {
      const p = {
        x: (ev.clientX - box.left) / zoom,
        y: (ev.clientY - box.top) / zoom,
      };
      target = targets.find((c) => inside(p, rects.get(c.id)))?.id;
      draw({
        start,
        end: target ? findNearestAnchor(p, rects.get(target)!) : p,
        target,
      });
    };
    const stop = (commit: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
      stopDrawing.current = undefined;
      draw(undefined);
      if (commit && target) ask({ from, to: parties.get(target)! });
    };
    const up = () => stop(true);
    const cancel = () => stop(false);
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') stop(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    stopDrawing.current = cancel;
    window.addEventListener('keydown', key);
    draw({ start, end: start });
  }
  const editExternal = (id: string) =>
    editDependency({ kind: 'external', id, trainId: b.team.trainId });
  if (b.view === 'features') {
    for (const f of b.features)
      if (
        f.placementY !== null &&
        f.startSprintIndex !== null &&
        f.endSprintIndex !== null
      )
        add(
          f.id,
          {
            x: f.startSprintIndex * columnWidth + 16,
            y: lane(f.projectId).top + f.placementY,
          },
          <FeatureSpanBar bar={f} />,
          (1 + f.endSprintIndex - f.startSprintIndex) * columnWidth - 32,
          58,
          f.id,
        );
  } else {
    for (const m of b.crossTeamMirrors)
      add(
        m.id,
        {
          x: displayX(m.placement.boardXPx),
          y: lane(m.placement.visualLaneKey).top + m.placement.yPx,
        },
        <CrossTeamMirrorCard card={m} open={() => open(m.sourceWorkItemId)} />,
        232,
        92,
        null,
        {
          id: m.sourceWorkItemId,
          type: 'cross_team_mirror',
          key: m.workItemKey,
          title: m.title,
          sprintIndex: m.sprintIndex,
        },
      );
    for (const x of b.externalTrackers)
      add(
        x.id,
        {
          x: displayX(x.placement.boardXPx),
          y: lane(x.placement.visualLaneKey).top + x.placement.yPx,
        },
        <ExternalTrackerCard card={x} open={() => editExternal(x.id)} />,
        232,
        92,
        null,
        {
          id: x.id,
          type: 'external_dependency',
          key: x.provider,
          title: x.title,
          sprintIndex: x.sprintIndex,
        },
      );
    for (const c of [...b.workItems, ...b.buffers]) {
      const p = c.placement;
      const work = 'workItemKey' in c;
      add(
        c.id,
        { x: displayX(p.boardXPx), y: lane(p.visualLaneKey).top + p.yPx },
        work ? (
          <WorkItemBoardCard
            card={c}
            stretch={
              (drag?.id === c.id ? drag.stretch : undefined) ??
              c.commitmentType === 'stretch'
            }
            open={() => open(c.id)}
          />
        ) : (
          <BufferBoardCard card={c} busy={busy} open={() => edit(c)} />
        ),
        232,
        work && c.isBlocked ? 162 : 126,
        work ? c.featureId : null,
        work ? card(c) : undefined,
      );
    }
  }
  const shown =
    !stories || lines === 'none' || (lines === 'card' && !chain)
      ? []
      : b.dependencyLines.filter((l) => !chain || chain.edgeIds.has(l.id));
  // Late lines are drawn last so they sit on top.
  const routes = routeDependencyConnectors(
    rects,
    [...shown].sort((x, y) => +(x.style === 'late') - +(y.style === 'late')),
  );
  const describe = (id: string) => {
    const p = parties.get(id)!;
    return p.type === 'external_dependency' ? p.title : p.key;
  };
  const editLine = (l: (typeof routes)[number]) =>
    l.kind === 'external'
      ? editExternal(l.dependencyId)
      : editDependency({
          kind: 'internal',
          id: l.dependencyId,
          fromWorkItemId: l.fromNodeId,
          toWorkItemId: l.toNodeId,
        });
  const cardHeight = (c: object) =>
    'landingSprintId' in c || 'sourceWorkItemId' in c
      ? 92
      : 'isBlocked' in c && c.isBlocked
        ? 162
        : 126;
  function preview({ id, position }: Node): Preview {
    const f = b.features.find((x) => x.id === id);
    const tracker =
      b.externalTrackers.find((x) => x.id === id) ??
      b.crossTeamMirrors.find((x) => x.id === id);
    const c = [...b.workItems, ...b.buffers].find((x) => x.id === id);
    const work = c && 'workItemKey' in c;
    const h = f ? 58 : cardHeight(tracker ?? c!);
    const source = lane(
      f?.projectId ?? (tracker ?? c)!.placement.visualLaneKey,
    );
    const hover =
      lanes.find(
        (l) =>
          position.y + h / 2 >= l.top &&
          position.y + h / 2 < l.top + l.effectiveHeightPx,
      ) ?? source;
    const target = f || work ? source : hover;
    const yPx = clampLaneRelativeY(
      Math.round(position.y - target.top),
      h,
      target.effectiveHeightPx,
    );
    const y = target.top + yPx;
    const base = {
      ...scope,
      view: b.view,
      subjectId: id,
      visualLaneKey: target.laneKey,
      yPx,
    };
    if (f)
      return {
        id,
        position: { x: f.startSprintIndex! * columnWidth + 16, y },
        placement: { ...base, subjectType: 'feature', xPx: 0 },
      };
    const x = Math.round(mapX(position.x, columnWidth, 530));
    const locked = {
      top: hover.top * zoom,
      height: hover.effectiveHeightPx * zoom,
    };
    if (tracker) {
      if (hover !== source)
        return {
          id,
          position,
          blocked: 'External dependencies stay in their lane.',
          blockedLane: locked,
        };
      const r = classifyBoardDrop(x, b.sprints, 'external_dependency')!;
      const dest = b.sprints[r.sprintIndex]!;
      const point = { x: displayX(r.sprintIndex * 530 + r.xPx), y };
      const mirror = 'sourceWorkItemId' in tracker;
      if (r.sprintIndex === tracker.sprintIndex)
        return {
          id,
          position: point,
          placement: {
            ...base,
            subjectType: mirror ? 'cross_team_mirror' : 'external_dependency',
            iterationId: dest.iterationId,
            xPx: r.xPx,
          },
        };
      if (mirror)
        return {
          id,
          position,
          blocked: 'Only the providing Team can change this Sprint.',
        };
      return {
        id,
        position: point,
        move: {
          path: `/api/external-dependencies/${id}/move-sprint`,
          body: {
            ...scope,
            targetIterationId: dest.iterationId,
            xPx: r.xPx,
            yPx,
            expectedMutationVersion: tracker.mutationVersion,
          },
        },
      };
    }
    if (!c) throw new Error('Missing board subject');
    if (!work && hover.isExternalDependenciesLane)
      return {
        id,
        position,
        blocked: 'Only external dependencies go in this lane.',
        blockedLane: locked,
      };
    if (work && hover !== source)
      return {
        id,
        position,
        blocked: 'Work items must stay in their Project lane.',
        blockedLane: {
          top: hover.top * zoom,
          height: hover.effectiveHeightPx * zoom,
        },
      };
    const subjectType = work ? 'work_item' : 'buffer';
    const from = c.sprintIndex;
    const raw = classifyBoardGeometryX(x, b.sprints.length, subjectType);
    const stretch = work && c.commitmentType === 'stretch';
    const same =
      raw?.sprintIndex === from &&
      raw.isStretch === (stretch && from < b.sprints.length - 1);
    const result = same
      ? { ...raw, xPx: x - from * 530 }
      : classifyBoardDrop(x, b.sprints, subjectType, b.sprints[from]);
    if (!result)
      return { id, position, blocked: 'Cannot move into an ended Sprint.' };
    const { sprintIndex: to, xPx, isStretch } = result;
    const point = { x: displayX(to * 530 + xPx), y };
    if (same || (from === to && stretch === isStretch))
      return { id, position: point, placement: { ...base, subjectType, xPx } };
    const dest = b.sprints[to]!;
    if ((work && c.isClosed) || dest.isStarted || b.sprints[from]?.isStarted)
      return {
        id,
        position,
        blocked:
          work && c.isClosed
            ? 'Reopen the item before moving it.'
            : 'Sprint already started.',
      };
    const common = {
      ...scope,
      xPx,
      yPx,
      expectedMutationVersion: c.mutationVersion,
    };
    const action = isStretch ? 'make_stretch' : from === to ? 'commit' : 'move';
    const title =
      action === 'make_stretch' && work
        ? 'Make ' + c.workItemKey + ' a stretch?'
        : (action === 'commit' ? 'Commit ' : 'Move ') +
          (work ? c.workItemKey : c.title) +
          ' to ' +
          dest.name +
          '?';
    return {
      id,
      position: point,
      stretch: isStretch,
      drop: {
        title,
        subject: c.title,
        action,
        wasStretch: stretch,
        from,
        to,
        sp: c.sizeSp ?? 0,
        path: work ? '/drop' : '/buffers/' + id + '/move',
        body: work
          ? {
              ...common,
              workItemId: id,
              action,
              targetSprintId: dest.iterationId,
            }
          : {
              ...common,
              targetIterationId: dest.iterationId,
              visualLaneKey: target.laneKey,
            },
      },
    };
  }
  function finish(p: Preview) {
    if (!p.blocked) bringForward(p.id);
    if (p.drop) {
      set(p);
      return;
    }
    set(undefined);
    if (p.placement) void write('/placement', 'PUT', p.placement);
    if (p.move) void write(p.move.path, 'POST', p.move.body);
  }
  function save(laneKey: string, heightPx: number) {
    size(undefined);
    void write('/lanes', 'PUT', { ...scope, view: b.view, laneKey, heightPx });
  }
  return (
    <div
      className={s.frame}
      style={{ width: 44 + width * zoom, minWidth: '100%' }}
      data-compact={zoom < 0.7}
    >
      <SprintHeaderRow
        columns={b.sprints}
        columnWidth={columnWidth * zoom}
        focused={focused}
        focus={focus}
      />
      <div style={{ display: 'flex' }}>
        <ProjectLaneColumn lanes={lanes} zoom={zoom} />
        <div
          className={s.canvas}
          data-anchors={stories && zoom >= 0.75 && !busy}
          style={{ width: width * zoom, minHeight: height * zoom }}
        >
          {lanes
            .filter((l) => l.isExternalDependenciesLane)
            .map((l) => (
              <div
                key={l.laneKey}
                className={s.externalBand}
                style={{
                  top: l.top * zoom,
                  height: l.effectiveHeightPx * zoom,
                }}
              />
            ))}
          {b.sprints.map((col, i) => (
            <div
              className={s.fence}
              data-now={col.isCurrent}
              key={col.iterationId}
              style={{
                left: i * columnWidth * zoom,
                width: columnWidth * zoom,
              }}
            />
          ))}
          {drag &&
            b.view === 'stories' &&
            (() => {
              const c = [
                ...b.workItems,
                ...b.buffers,
                ...b.externalTrackers,
                ...b.crossTeamMirrors,
              ].find((c) => c.id === drag.id);
              if (!c) return null;
              return (
                <div
                  className={s.origin}
                  style={{
                    left: displayX(c.placement.boardXPx) * zoom,
                    top:
                      (lane(c.placement.visualLaneKey).top + c.placement.yPx) *
                      zoom,
                    width: 232 * zoom,
                    height: cardHeight(c) * zoom,
                  }}
                />
              );
            })()}
          {(routes.length > 0 || link) && (
            <svg
              className={s.lines}
              viewBox={`0 0 ${width} ${height}`}
              width={width * zoom}
              height={height * zoom}
              aria-hidden="true"
            >
              {routes.map((r) => {
                const [color, w, dash] = STROKES[r.style];
                const stroke = color ?? r.featureSwatchColor ?? '#3F3C37';
                const faded =
                  highlight.length > 0 &&
                  !highlight.includes(r.featureId ?? '');
                return (
                  <g key={r.id} data-line={r.style} opacity={faded ? 0.25 : 1}>
                    <path
                      d={r.d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={w}
                      strokeDasharray={dash}
                    />
                    <path d={r.head} fill={stroke} />
                  </g>
                );
              })}
              {link && (
                <path
                  data-line="preview"
                  d={`M${link.start.x} ${link.start.y} C${(link.start.x + link.end.x) / 2} ${link.start.y} ${(link.start.x + link.end.x) / 2} ${link.end.y} ${link.end.x} ${link.end.y}`}
                  fill="none"
                  stroke="#E07F24"
                  strokeWidth={2}
                />
              )}
              {link?.target && (
                <rect
                  x={link.end.x - 5}
                  y={link.end.y - 5}
                  width={10}
                  height={10}
                  fill="#E07F24"
                />
              )}
            </svg>
          )}
          {height > 0 && width > 0 && (
            <ReactFlow
              nodes={nodes}
              viewport={{ x: 0, y: 0, zoom }}
              minZoom={0.2}
              maxZoom={2}
              nodeDragThreshold={0}
              nodesConnectable={false}
              nodesDraggable={!busy && !drag?.drop}
              elementsSelectable={false}
              panOnDrag={false}
              zoomOnDoubleClick={false}
              zoomOnPinch={false}
              zoomOnScroll={false}
              preventScrolling={false}
              autoPanOnNodeDrag={false}
              onNodeDragStart={(_, n) => {
                startPosition.current = n.position;
              }}
              onNodeClick={(e, n) => {
                if (e.timeStamp - dragEnded.current < 300) return;
                if ((e.target as Element).closest('button, a')) return;
                if (!stories) return;
                if (lines !== 'card') {
                  if (b.externalTrackers.some((x) => x.id === n.id))
                    editExternal(n.id);
                  return;
                }
                if (b.buffers.some((x) => x.id === n.id)) return;
                select(selected === n.id ? undefined : n.id);
              }}
              onPaneClick={() => {
                select(undefined);
                clearLocated();
              }}
              onNodeDrag={(_, n) => {
                if (moved(n.position)) set({ ...preview(n), drop: undefined });
              }}
              onNodeDragStop={(e, n) => {
                if (!moved(n.position)) return;
                dragEnded.current = e.timeStamp;
                finish(preview(n));
              }}
            >
              {routes.length > 0 && !link && (
                <ViewportPortal>
                  <svg
                    className={s.lineHits}
                    width={width}
                    height={height}
                    viewBox={`0 0 ${width} ${height}`}
                  >
                    {routes.map((r) => {
                      const label = `${describe(r.fromNodeId)} → ${describe(r.toNodeId)}`;
                      return (
                        <path
                          key={r.id}
                          d={r.d}
                          strokeWidth={12 / zoom}
                          role="button"
                          tabIndex={0}
                          aria-label={'Edit dependency ' + label}
                          data-line-hit={r.id}
                          onPointerDown={(e) => {
                            linePress.current = { x: e.clientX, y: e.clientY };
                          }}
                          onClick={(e) => {
                            const from = linePress.current;
                            linePress.current = null;
                            if (
                              from &&
                              Math.hypot(
                                e.clientX - from.x,
                                e.clientY - from.y,
                              ) >= 4
                            )
                              return;
                            editLine(r);
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter' && e.key !== ' ') return;
                            e.preventDefault();
                            editLine(r);
                          }}
                        >
                          <title>{label}</title>
                        </path>
                      );
                    })}
                  </svg>
                </ViewportPortal>
              )}
            </ReactFlow>
          )}
          {lanes.map((l) => {
            const clamp = (n: number) =>
              Math.min(10000, Math.max(l.minHeightPx, Math.round(n)));
            return (
              <div
                key={l.laneKey}
                className={s.grip}
                role="separator"
                aria-disabled={busy}
                aria-label={'Resize ' + l.name}
                aria-orientation="horizontal"
                aria-valuenow={l.effectiveHeightPx}
                aria-valuemin={l.minHeightPx}
                aria-valuemax={10000}
                tabIndex={0}
                style={{ top: (l.top + l.effectiveHeightPx) * zoom - 6 }}
                onKeyDown={(e) => {
                  if (busy) return;
                  if (!['ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return;
                  e.preventDefault();
                  save(
                    l.laneKey,
                    e.key === 'Home'
                      ? l.minHeightPx
                      : clamp(
                          l.effectiveHeightPx +
                            (e.key === 'ArrowDown' ? 1 : -1) *
                              (e.shiftKey ? 64 : 16),
                        ),
                  );
                }}
                onPointerDown={(e) => {
                  if (busy) return;
                  const el = e.currentTarget;
                  el.setPointerCapture(e.pointerId);
                  const start = e.clientY;
                  const value = (ev: PointerEvent) =>
                    clamp(l.effectiveHeightPx + (ev.clientY - start) / zoom);
                  el.onpointermove = (ev) =>
                    size({ key: l.laneKey, height: value(ev) });
                  el.onlostpointercapture = () => {
                    el.onpointermove = null;
                    size(undefined);
                  };
                  el.onpointerup = (ev) => {
                    el.onpointerup = null;
                    save(l.laneKey, value(ev));
                  };
                }}
              />
            );
          })}
          {drag?.blocked && (
            <div className={s.blocked} style={drag.blockedLane}>
              <span>{drag.blocked}</span>
            </div>
          )}
        </div>
      </div>
      {confirm && (
        <BoardAddDependencyConfirmDialog
          board={b}
          from={confirm.from}
          to={confirm.to}
          refresh={refresh}
          close={() => ask(undefined)}
        />
      )}
      {drag?.drop && (
        <BoardDropConfirmDialog
          board={b}
          drop={drag.drop}
          busy={busy}
          close={() => set(undefined)}
          confirm={async () => {
            await write(drag.drop!.path, 'POST', drag.drop!.body);
            set(undefined);
          }}
        />
      )}
    </div>
  );
}
