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
  columnWidth,
  focus,
  focused,
}: {
  columns: PiBoardSprintColumn[];
  columnWidth: number;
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
            style={{ width: columnWidth }}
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
              aria-pressed={focused === i}
              onClick={() => focus(i)}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="M15.5 15.5L20 20M7.8 10.5H13.2" />
                {focused !== i && <path d="M10.5 7.8V13.2" />}
              </svg>
            </button>
            <small>
              {date(c.scheduledStartDate)} – {date(c.scheduledEndDate)}
            </small>
            <button
              className={s.loadNumber}
              data-band={c.load?.band}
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
                  <b>
                    {c.committedBaseSp}
                    {c.stretchSp > 0 ? ' + ' + c.stretchSp : ''}
                  </b>
                  <span> / {c.forecastSp ?? '—'}</span>
                </>
              )}
            </button>
            <span
              className={s.hint}
              role="tooltip"
              id={'load-' + c.iterationId}
            >
              Committed + Stretch vs Capacity. Click to toggle to{' '}
              {percent ? 'SP' : 'percentage'}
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
