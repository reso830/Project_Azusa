import type { PiBoardBufferCard } from '@/domain/pi-board';
import s from './pi-board.module.css';
export function BufferBoardCard({
  card: c,
  open,
  busy,
}: {
  card: PiBoardBufferCard;
  open: () => void;
  busy: boolean;
}) {
  const released = c.status === 'released';
  return (
    <article
      className={s.card + ' ' + s.buffer}
      style={{ opacity: released ? 0.55 : 1, borderLeftColor: c.categoryColor }}
    >
      <header>
        <span>
          Buffer ·{' '}
          {released ? 'released at Sprint close' : 'outside the commitment'}
        </span>
        <b>
          {c.sizeSp}
          <small> SP</small>
        </b>
      </header>
      <button className="nodrag" disabled={busy || released} onClick={open}>
        {c.title}
      </button>
      <footer>
        {c.holder ? (
          <>
            <i style={{ background: c.holder.avatarColor }}>
              {c.holder.initials}
            </i>
            {c.holder.fullName}
          </>
        ) : (
          'Unassigned'
        )}
      </footer>
    </article>
  );
}
