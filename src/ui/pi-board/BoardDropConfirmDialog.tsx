import { MutationDialog } from '../organization/controls';
import type { TeamPiBoardView } from '@/domain/pi-board';
import { calculateLoad } from '@/domain/capacity/load';
import s from './pi-board.module.css';
export type Drop = {
  title: string;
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
  return (
    <MutationDialog
      title={drop.title}
      close={close}
      busy={busy}
      className={s.dialog}
    >
      {[...new Set([drop.from, drop.to])].map((i) => {
        const c = board.sprints[i]!;
        const after =
          c.plannedSp +
          (i === drop.to ? drop.sp : 0) -
          (i === drop.from ? drop.sp : 0);
        function value(n: number) {
          const load =
            c.forecastSp === null ? null : calculateLoad(n, c.forecastSp);
          return (
            <span>
              {n} SP{' '}
              <b data-band={load?.band}>
                {load?.loadPct == null ? '—' : Math.round(load.loadPct) + '%'}
              </b>
            </span>
          );
        }
        return (
          <p key={i}>
            <strong>{c.name}</strong> · {value(c.plannedSp)} → {value(after)}
          </p>
        );
      })}
      <footer>
        <button onClick={close} disabled={busy}>
          Cancel
        </button>
        <button className={s.primary} disabled={busy} onClick={confirm}>
          Confirm
        </button>
      </footer>
    </MutationDialog>
  );
}
