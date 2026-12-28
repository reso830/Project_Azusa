import type { PiBoardCrossTeamMirrorCard } from '@/domain/dependencies';
import { KumikoIcon } from '../icons/KumikoIcon';
import s from './pi-board.module.css';

export function For({
  items,
  label = 'For',
}: {
  items: { workItemKey: string }[];
  label?: string;
}) {
  return (
    <small>
      {label} <code>{items[0]?.workItemKey}</code>
      {items.length > 1 && ` +${items.length - 1}`}
    </small>
  );
}

export function CrossTeamMirrorCard({
  card: c,
  open,
}: {
  card: PiBoardCrossTeamMirrorCard;
  open: () => void;
}) {
  return (
    <article className={s.tracker} data-key={c.workItemKey}>
      <header>
        <KumikoIcon name="lock" size={12} />
        <span>Planned on {c.sourceTeamName}&apos;s board</span>
      </header>
      <button className="nodrag" onClick={open}>
        {c.workItemKey} · {c.title}
      </button>
      <For items={c.consumingWorkItems} />
    </article>
  );
}
