import type { PiBoardExternalTrackerCard } from '@/domain/dependencies';
import { KumikoIcon } from '../icons/KumikoIcon';
import { For } from './CrossTeamMirrorCard';
import s from './pi-board.module.css';

export function ExternalTrackerCard({
  card: c,
  open,
}: {
  card: PiBoardExternalTrackerCard;
  open: () => void;
}) {
  return (
    <article className={s.tracker} data-tracker={c.id}>
      <header>
        <KumikoIcon
          name="dependency-external"
          size={13}
          label="Outside Azusa"
        />
        <span>{c.provider}</span>
      </header>
      <button className="nodrag" onClick={open} aria-label={'Edit ' + c.title}>
        {c.title}
      </button>
      <For
        items={c.consumingWorkItems}
        label={c.direction === 'successor' ? 'Waits on' : undefined}
      />
    </article>
  );
}
