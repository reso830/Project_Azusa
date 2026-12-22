import { useRef, useState } from 'react';
import { ReactFlow, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  classifyBoardDrop,
  classifyBoardGeometryX,
  clampLaneRelativeY,
  type TeamPiBoardView,
  type PiBoardBufferCard,
} from '@/domain/pi-board';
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
};
export function PiBoardCanvas({
  board: b,
  zoom,
  columnWidth,
  focused,
  focus,
  highlight,
  open,
  edit,
  write,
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
  write: Write;
  busy: boolean;
}) {
  const [drag, set] = useState<Preview>();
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
  function add(
    id: string,
    origin: Point,
    label: React.ReactNode,
    w: number,
    h: number,
    feature?: string | null,
  ) {
    const active = drag?.id === id;
    nodes.push({
      id,
      position: active ? drag.position : origin,
      data: { label },
      type: 'default',
      measured: { width: w, height: h },
      className: s.node,
      style: {
        width: w,
        height: h,
        opacity:
          highlight.length && !highlight.includes(feature ?? '') ? 0.35 : 1,
        boxShadow: active ? '0 8px 25px #0003' : undefined,
        cursor: active && drag.blocked ? 'not-allowed' : undefined,
      },
      zIndex: active ? 10 : front === id ? 2 : 1,
      connectable: false,
      selectable: false,
    });
  }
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
  } else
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
      );
    }
  function preview({ id, position }: Node): Preview {
    const f = b.features.find((x) => x.id === id);
    const c = [...b.workItems, ...b.buffers].find((x) => x.id === id);
    const h = f ? 58 : c && 'isBlocked' in c && c.isBlocked ? 162 : 126;
    const source = lane(f?.projectId ?? c!.placement.visualLaneKey);
    const hover =
      lanes.find(
        (l) =>
          position.y + h / 2 >= l.top &&
          position.y + h / 2 < l.top + l.effectiveHeightPx,
      ) ?? source;
    const work = c && 'workItemKey' in c;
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
    if (!c) throw new Error('Missing board subject');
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
    const x = Math.round(mapX(position.x, columnWidth, 530));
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
          style={{ width: width * zoom, minHeight: height * zoom }}
        >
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
              const c = [...b.workItems, ...b.buffers].find(
                (c) => c.id === drag.id,
              );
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
                    height:
                      ('isBlocked' in c && c.isBlocked ? 162 : 126) * zoom,
                  }}
                />
              );
            })()}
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
              onNodeDrag={(_, n) => {
                if (moved(n.position)) set({ ...preview(n), drop: undefined });
              }}
              onNodeDragStop={(_, n) => {
                if (moved(n.position)) finish(preview(n));
              }}
            />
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
