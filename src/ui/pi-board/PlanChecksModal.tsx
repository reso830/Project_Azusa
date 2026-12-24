import type { TeamPiBoardView } from '@/domain/pi-board';
import { MutationDialog } from '../organization/controls';
import { KumikoIcon } from '../icons/KumikoIcon';
import s from './pi-board.module.css';
const labels = { order: 'Order', cross_team: 'Cross-team', load: 'Load' };
export function PlanChecksModal({
  board,
  close,
  locate,
  locateCard,
}: {
  board: TeamPiBoardView;
  close: () => void;
  locate: (i: number) => void;
  locateCard: (workItemId: string) => void;
}) {
  const checks = board.planChecks;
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
      {checks.length ? (
        checks.map((c) => (
          <div
            className={s.issue}
            key={
              c.kind === 'load'
                ? c.sprintId
                : `${c.kind}:${c.dependencyId}:${c.targetWorkItemId}`
            }
          >
            <KumikoIcon name="warning" />
            <span>
              <b>{labels[c.kind]}</b>
              {c.message}
            </span>
            <button
              aria-label={
                'Locate ' +
                (c.kind === 'load' ? c.sprintName : c.targetWorkItemKey)
              }
              onClick={() => {
                close();
                if (c.kind === 'load') locate(c.sprintIndex);
                else locateCard(c.targetWorkItemId);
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
        <p>All clear. No plan issues.</p>
      )}
      <dl aria-label="What each check looks for">
        <dt>Order</dt>
        <dd>
          A card is planned in an earlier Sprint than a card it depends on.
        </dd>
        <dt>Cross-team</dt>
        <dd>
          Another team’s delivery lands after the Sprint where your card needs
          it.
        </dd>
        <dt>Load</dt>
        <dd>
          A Sprint’s planned work is under 85% or over 115% of its capacity.
        </dd>
      </dl>
    </MutationDialog>
  );
}
