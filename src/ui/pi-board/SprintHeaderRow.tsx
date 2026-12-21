import { useState } from 'react';
import { sprintDisplayName } from '@/domain/organization/cadence';
import type { PiBoardSprintColumn } from '@/domain/pi-board';
import s from './pi-board.module.css';
const date = (value: string) =>
  new Date(value + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
export function SprintHeaderRow({
  columns,
  zoom,
  focus,
  focused,
}: {
  columns: PiBoardSprintColumn[];
  zoom: number;
  focus: (i: number) => void;
  focused?: number;
}) {
  const [percent, toggle] = useState(false);
  return (
    <div className={s.headers}>
      <div />
      {columns.map((c, i) => {
        const pct = c.load?.loadPct;
        const ratio = c.forecastSp ? 100 / c.forecastSp : 0;
        return (
          <section
            key={c.iterationId}
            style={{ width: 530 * zoom }}
            data-now={c.isCurrent}
          >
            <div className={s.sprintName}>
              <strong>{sprintDisplayName(c)}</strong>
              {c.isCurrent && <em>NOW</em>}
            </div>
            <button
              aria-label={
                focused === i ? 'Back to Fit' : 'Zoom to Sprint ' + c.name
              }
              onClick={() => focus(i)}
            >
              {focused === i ? '⊖' : '⊕'}
            </button>
            <small>
              {date(c.scheduledStartDate)} – {date(c.scheduledEndDate)}
            </small>
            <button
              onClick={() => toggle(!percent)}
              aria-describedby={'load-' + c.iterationId}
              aria-pressed={percent}
            >
              {percent ? (
                pct == null ? (
                  '—'
                ) : (
                  Math.round(pct) + '%'
                )
              ) : (
                <>
                  {c.committedBaseSp}
                  {c.stretchSp > 0 ? ' + ' + c.stretchSp : ''} /{' '}
                  {c.forecastSp ?? '—'}
                </>
              )}
            </button>
            <span
              className={s.hint}
              role="tooltip"
              id={'load-' + c.iterationId}
            >
              Toggle load percentage
            </span>
            <div className={s.gauge} data-band={c.load?.band}>
              <i style={{ width: c.committedBaseSp * ratio + '%' }} />
              <i style={{ width: c.stretchSp * ratio + '%' }} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
