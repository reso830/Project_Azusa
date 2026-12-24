import type { TeamPiBoardView } from '@/domain/pi-board';
import { KumikoIcon } from '../icons/KumikoIcon';
import s from './pi-board.module.css';
export function BoardLegendPopover({ board }: { board: TeamPiBoardView }) {
  return (
    <div className={s.pop + ' ' + s.legend} id="legend" popover="auto">
      <strong>Categories</strong>
      <div>
        {board.categories
          .filter((c) => c.recordStatus === 'active')
          .map((c) => (
            <div
              key={c.id}
              style={{ borderLeft: '4px solid ' + c.color, paddingLeft: 8 }}
            >
              {c.name}
            </div>
          ))}
      </div>
      {board.view === 'stories' && (
        <>
          <strong>Lines</strong>
          <div>
            <div>
              <span className={s.lineKey} aria-hidden="true" /> Delivery flow
              (feature colour)
            </div>
            <div>
              <span
                className={s.lineKey}
                data-kind="cross"
                aria-hidden="true"
              />{' '}
              Across features or projects
            </div>
            <div>
              <span className={s.lineKey} data-kind="late" aria-hidden="true" />{' '}
              Late dependency
            </div>
          </div>
        </>
      )}
      <strong>Cards</strong>
      <div>
        <div>
          <KumikoIcon name="commit-stretch" /> Stretch (planned, not committed)
        </div>
        <div>
          <KumikoIcon name="commit-buffer" /> Buffer
        </div>
        <div>
          <KumikoIcon name="warning" /> Plan issue
        </div>
      </div>
    </div>
  );
}
