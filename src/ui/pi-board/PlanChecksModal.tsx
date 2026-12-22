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
          <button aria-label="Close plan checks" onClick={close}>
            ×
          </button>
        </>
      }
      busy={false}
      close={close}
      className={s.checks}
    >
      {board.planChecks.length ? (
        board.planChecks.map((c) => (
          <div className={s.issue} key={c.sprintId}>
            <KumikoIcon name="warning" />
            <span>
              <b>Load</b>
              {c.message}
            </span>
            <button
              aria-label={'Locate ' + c.sprintName}
              onClick={() => {
                close();
                locate(c.sprintIndex);
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="7" />
                <circle
                  cx="12"
                  cy="12"
                  r="1.6"
                  fill="currentColor"
                  stroke="none"
                />
                <path d="M12 2.5V6.5M12 17.5V21.5M2.5 12H6.5M17.5 12H21.5" />
              </svg>
            </button>
          </div>
        ))
      ) : (
        <p>All clear. No load issues.</p>
      )}
      <dl aria-label="What each check looks for">
        <dt>Load</dt>
        <dd>
          A Sprint’s planned work is under 85% or over 115% of its capacity.
        </dd>
      </dl>
    </MutationDialog>
  );
}
