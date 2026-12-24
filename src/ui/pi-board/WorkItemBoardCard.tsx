import type { PiBoardWorkItemCard } from '@/domain/pi-board';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import { KumikoIcon } from '../icons/KumikoIcon';
import s from './pi-board.module.css';
export function Status({ state, label }: { state: string; label: string }) {
  return (
    <span className={s.state}>
      <KumikoIcon
        name={
          state === 'done'
            ? 'status-done'
            : state === 'active' || state === 'in_progress'
              ? 'status-in-progress'
              : 'status-not-started'
        }
        size={16}
        label={label}
      />
    </span>
  );
}
export function WorkItemBoardCard({
  card: c,
  stretch,
  open,
}: {
  card: PiBoardWorkItemCard;
  stretch: boolean;
  open: () => void;
}) {
  return (
    <article
      className={s.card}
      data-key={c.workItemKey}
      style={{ borderLeftColor: c.categoryColor }}
    >
      <header
        style={{
          background: c.featureColorToken
            ? getFeaturePastel(c.featureColorToken).bg
            : '#f4f1ec',
        }}
      >
        <span>{c.featureName ?? 'No feature'}</span>
        <b>
          {c.sizeSp === null ? '—' : String(c.sizeSp).padStart(2, '0')}
          <small> SP</small>
        </b>
      </header>
      <div>
        <Status state={c.stateType} label={c.stateName} />
        {c.workItemKey}
        {c.crossTeamBadge && (
          <span className={s.cue}>
            <KumikoIcon
              name={
                c.crossTeamBadge.kind === 'external'
                  ? 'dependency-external'
                  : 'dependency'
              }
              size={14}
              label={
                c.crossTeamBadge.kind === 'external'
                  ? 'Depends on outside Azusa'
                  : 'Depends on another team'
              }
            />
            {c.crossTeamBadge.label}
            {c.crossTeamBadge.count > 1 && ` +${c.crossTeamBadge.count - 1}`}
          </span>
        )}
        {stretch && (
          <KumikoIcon name="commit-stretch" label="Stretch" size={18} />
        )}
        {c.planIssueTooltips.length > 0 && (
          <span className={s.planIssue} title={c.planIssueTooltips.join('\n')}>
            <KumikoIcon
              name="warning"
              size={15}
              color="#C2650E"
              label={c.planIssueTooltips.join(' ')}
            />
          </span>
        )}
      </div>
      <button
        className="nodrag"
        onClick={open}
        aria-describedby={'hint-' + c.id}
      >
        {c.title}
      </button>
      <footer>
        <i style={{ background: c.owner?.avatarColor }}>{c.owner?.initials}</i>
        <button
          className="nodrag"
          aria-label={'Open ' + c.workItemKey}
          aria-describedby={'hint-' + c.id}
          onClick={open}
        >
          <KumikoIcon name="expand" size={16} />
        </button>
      </footer>
      {c.isBlocked && (
        <aside>
          <KumikoIcon name="flag-blocked" size={15} />
          <span>Blocked · {c.blockedReason}</span>
        </aside>
      )}
      <span id={'hint-' + c.id} role="tooltip" className={s.hint}>
        {c.stateName} · {c.owner?.fullName ?? 'Unassigned'}
        {c.isBlocked && ' · ' + c.blockedReason}
      </span>
    </article>
  );
}
