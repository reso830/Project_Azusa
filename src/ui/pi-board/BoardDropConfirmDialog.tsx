import { MutationDialog } from '../organization/controls';
import type { TeamPiBoardView } from '@/domain/pi-board';
import { calculateLoad } from '@/domain/capacity/load';
import s from './pi-board.module.css';
export type Drop = {
  title: string;
  subject: string;
  action: 'move' | 'commit' | 'make_stretch';
  wasStretch?: boolean;
  from: number;
  to: number;
  sp: number;
  path: string;
  body: object;
};
export function BoardDropConfirmDialog({
  board,
  drop,
  close,
  confirm,
  busy,
}: {
  board: TeamPiBoardView;
  drop: Drop;
  close: () => void;
  confirm: () => void;
  busy: boolean;
}) {
  const from = board.sprints[drop.from]!;
  const to = board.sprints[drop.to]!;
  const moving = drop.from !== drop.to;
  const stretch = drop.action === 'make_stretch';
  const label = stretch
    ? 'Make stretch'
    : moving
      ? 'Move to ' + to.name
      : 'Commit';
  const description = stretch
    ? (moving
        ? 'moves to ' + to.name + ' and counts in its total'
        : 'stays in ' +
          to.name +
          ' and still counts in its ' +
          to.plannedSp +
          ' SP') +
      ', as planned but not committed. It may carry into ' +
      (board.sprints[drop.to + 1]?.name ?? 'the next PI') +
      '.'
    : moving
      ? 'moves from ' +
        from.name +
        ' to ' +
        to.name +
        (drop.wasStretch ? ' and is no longer a stretch.' : '.')
      : 'is no longer a stretch. It becomes part of the ' +
        to.name +
        ' commitment.';
  return (
    <MutationDialog
      title={drop.title}
      close={close}
      busy={busy}
      className={s.confirm}
    >
      <p>
        {drop.subject} ({drop.sp} SP) {description}
      </p>
      {moving && (
        <div className={s.impact}>
          {[drop.from, drop.to].map((i) => {
            const c = board.sprints[i]!;
            const after =
              c.plannedSp +
              (i === drop.to ? drop.sp : 0) -
              (i === drop.from ? drop.sp : 0);
            const load =
              c.forecastSp === null ? null : calculateLoad(after, c.forecastSp);
            return (
              <div key={i}>
                <b>{c.name}</b>
                <span>
                  {c.plannedSp} SP → <b>{after} SP</b>
                </span>
                <strong data-band={load?.band}>
                  {load?.loadPct == null ? '—' : Math.round(load.loadPct) + '%'}
                </strong>
              </div>
            );
          })}
        </div>
      )}
      <footer>
        <button onClick={close} disabled={busy}>
          Cancel
        </button>
        <button className={s.primary} disabled={busy} onClick={confirm}>
          {label}
        </button>
      </footer>
    </MutationDialog>
  );
}
