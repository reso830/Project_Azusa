import type { TeamPiBoardView } from '@/domain/pi-board';
import { MutationDialog } from '../organization/controls';
import { KumikoIcon } from '../icons/KumikoIcon';
import s from './pi-board.module.css';
export function PlanChecksModal({
  board,
  close,
  locate,
}: {
  board: TeamPiBoardView;
  close: () => void;
  locate: (i: number) => void;
}) {
  return (
    <MutationDialog
      title={
        <>
          Plan checks
          <button className={s.dismiss} aria-label="Close" onClick={close}>
            ×
          </button>
        </>
      }
      busy={false}
      close={close}
      className={s.dialog}
    >
      {board.planChecks.length ? (
        board.planChecks.map((c) => (
          <div className={s.issue} key={c.sprintId}>
            <KumikoIcon name="warning" />
            <b>Load</b>
            {c.message}
            <button
              aria-label={'Locate ' + c.sprintName}
              onClick={() => {
                close();
                locate(c.sprintIndex);
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="6" />
                <path d="M10 0v6m0 8v6M0 10h6m8 0h6" />
              </svg>
            </button>
          </div>
        ))
      ) : (
        <p>All clear. No load issues.</p>
      )}
      <footer>
        <b>Load</b> Planned SP as a percentage of forecast capacity.
        <button onClick={close}>Done</button>
      </footer>
    </MutationDialog>
  );
}
