'use client';

import { useState, type ReactNode } from 'react';
import type { PiBriefCapacityView } from '@/domain/pi-brief';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { BriefTooltip } from './BriefTooltip';
import s from './pi-brief.module.css';

type Slice = { key: string; label: string; color: string; pct: number };

// The gauge sweeps 270 degrees clockwise from the lower left for 0 to 150%.
function point(pct: number, radius: number) {
  const angle = ((pct * 1.8 - 135) * Math.PI) / 180;
  return [
    96 + radius * Math.sin(angle),
    78 - radius * Math.cos(angle),
  ] as const;
}
function arc(from: number, to: number, radius: number) {
  const [x1, y1] = point(from, radius);
  const [x2, y2] = point(to, radius);
  const large = to - from > 100 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
const bands = [
  [0, 85, 'var(--color-brand-orange)'],
  [85, 115, 'var(--color-load-green)'],
  [115, 150, 'var(--color-load-red)'],
] as const;

function Gauge({
  label,
  caption,
  pct,
  neutral,
  slices,
}: {
  label: string;
  caption: string[];
  pct: number | null;
  neutral: boolean;
  slices: Slice[];
}) {
  const used = slices.filter((slice) => slice.pct > 0);
  const arcs = used.map((slice, index) => {
    const before = used.slice(0, index).reduce((sum, { pct }) => sum + pct, 0);
    const gap = index ? 0.4 : 0;
    return {
      ...slice,
      from: Math.min(before + (slice.pct > gap ? gap : 0), 150),
      to: Math.min(before + slice.pct, 150),
    };
  });
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="30 0 166 136"
      className={s.gauge}
      data-band={neutral ? 'none' : undefined}
    >
      {neutral ? (
        <path d={arc(0, 150, 60)} stroke="#a39c93" strokeWidth="2.5" />
      ) : (
        bands.map(([from, to, color]) => (
          <path
            key={from}
            d={arc(from, to, 60)}
            stroke={color}
            strokeWidth="2.5"
          />
        ))
      )}
      {!arcs.length && (
        <path
          d={arc(0, 150, 48)}
          stroke="var(--color-hairline-soft)"
          strokeWidth="15"
        />
      )}
      {arcs
        .filter(({ from, to }) => to > from)
        .map((slice) => (
          <path
            key={slice.key}
            d={arc(slice.from, slice.to, 48)}
            stroke={slice.color}
            strokeWidth="15"
          >
            <title>{slice.label}</title>
          </path>
        ))}
      {[0, 85, 100, 115, 150].map((tick) => {
        const [x1, y1] = point(tick, 61.25);
        const [x2, y2] = point(tick, 67);
        const [x, y] = point(tick, 73);
        return (
          <g key={tick}>
            <line {...{ x1, y1, x2, y2 }} />
            <text
              x={x}
              y={y}
              textAnchor={tick === 0 ? 'end' : tick === 85 ? 'middle' : 'start'}
            >
              {tick}
            </text>
          </g>
        );
      })}
      <text x="96" y="75" className={s.gaugeValue}>
        {pct === null ? '—' : pct.toFixed(1) + ' %'}
      </text>
      {caption.map((line, index) => (
        <text
          key={line}
          x="96"
          y={(caption.length > 1 ? 89.5 : 91) + index * 7.5}
          className={s.gaugeCaption}
        >
          {line}
        </text>
      ))}
    </svg>
  );
}

function CategoryTable({
  label,
  columns,
  children,
}: {
  label: string;
  columns: [string, string];
  children: ReactNode;
}) {
  return (
    <table className={s.categories} aria-label={label}>
      <thead>
        <tr>
          <th scope="col">Category</th>
          {columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      {children}
    </table>
  );
}

function CategoryName({ color, name }: { color: string; name: string }) {
  return (
    <span className={s.category}>
      <i
        aria-hidden="true"
        className={s.swatch}
        style={{ background: color }}
      />
      <span>{name}</span>
    </span>
  );
}

function Development({ view }: { view: PiBriefCapacityView['development'] }) {
  const { plannedSp, forecastSp, utilizationPct, band, categories } = view;
  return (
    <div className={s.gaugeLayout}>
      <Gauge
        label={
          utilizationPct === null
            ? `Allocation gauge: ${plannedSp} SP planned, no forecast yet`
            : `Allocation gauge, 0 to 150 percent of the ${forecastSp} SP forecast, healthy band 85 to 115: ${utilizationPct.toFixed(1)} percent planned`
        }
        caption={['Dev’t capacity', 'utilization']}
        pct={utilizationPct}
        neutral={band === 'none'}
        slices={
          band === 'none'
            ? []
            : categories.map((row) => ({
                key: row.categoryId,
                label: `${row.name} · ${row.plannedSp} SP`,
                color: row.color,
                pct: (row.plannedSp * 100) / forecastSp!,
              }))
        }
      />
      <CategoryTable
        label="Planned SP by category"
        columns={['Planned', 'Budget']}
      >
        <tbody>
          {categories.map((row) => (
            <tr key={row.categoryId}>
              <th scope="row">
                <CategoryName color={row.color} name={row.name} />
                {row.isArchived && <small>Archived</small>}
              </th>
              <td data-over={row.overBudget || undefined}>
                <b>{row.plannedSp}</b>
                {row.overBudget && (
                  <span className={s.visuallyHidden}> over budget</span>
                )}
              </td>
              <td>{row.budgetSp ?? '—'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>
              <b>{plannedSp}</b>
            </td>
            <td>{forecastSp ?? '—'}</td>
          </tr>
        </tfoot>
      </CategoryTable>
    </div>
  );
}

function Raw({ view }: { view: PiBriefCapacityView['raw'] }) {
  const available = view.mode === 'available_capacity';
  return (
    <>
      <div className={s.gaugeLayout}>
        <Gauge
          label={`${view.label} gauge, 0 to 150 percent of ${view.grossFteDays.toFixed(1)} member days: ${view.utilizationPct === null ? 'no member days yet' : view.utilizationPct.toFixed(1) + ' percent'}`}
          caption={[view.label]}
          pct={view.utilizationPct}
          neutral={view.band === 'none'}
          // Without a forecast the gauge shows available development alone.
          slices={(available ? view.rows.slice(0, 1) : view.rows).map(
            (row) => ({
              key: row.key,
              label: `${row.label} · ${row.days.toFixed(1)} days`,
              color: row.color,
              pct: row.sharePct ?? 0,
            }),
          )}
        />
        <CategoryTable label="Where the days go" columns={['Share', 'Days']}>
          <tbody>
            {view.rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">
                  <CategoryName color={row.color} name={row.label} />
                </th>
                <td>
                  {row.sharePct === null ? '—' : row.sharePct.toFixed(1) + '%'}
                </td>
                <td>
                  <b>{row.days.toFixed(1)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </CategoryTable>
      </div>
      {view.hasOverDeductedWarning && (
        <p className={s.note}>
          Deductions exceed the available time on some days.
        </p>
      )}
    </>
  );
}

function Sprints({ view }: { view: PiBriefCapacityView['sprints'] }) {
  const { velocitySummary: velocity, rows } = view;
  if (!rows.length)
    return <p className={s.empty}>No Sprints in this PI yet.</p>;
  const formula =
    velocity.value === null
      ? 'No normalized velocity yet'
      : `Forecast = dev days × ${velocity.value.toFixed(2)} SP/day`;
  return (
    <table className={s.sprints} aria-label="Capacity by Sprint">
      <thead>
        <tr>
          <th scope="col">Sprint</th>
          <th scope="col">Dev days</th>
          <th scope="col">
            <GlossaryTerm termId="forecast-sp">Forecast</GlossaryTerm>{' '}
            <BriefTooltip
              label={`${formula}. ${velocity.label}`}
              className={s.infoTip}
              tip={
                <>
                  <b>{formula}</b>
                  {velocity.label}
                </>
              }
            >
              <KumikoIcon name="info" size={13} />
            </BriefTooltip>
          </th>
          <th scope="col">Planned</th>
          <th scope="col">
            <GlossaryTerm termId="load">Load</GlossaryTerm>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const forecast = row.forecastSpDisplay;
          const load =
            row.loadPct === null ? '—' : Math.round(row.loadPct) + '%';
          // Scale both segments together when planned work exceeds forecast.
          const scale = Math.max(forecast ?? 0, row.plannedSp);
          const share = (sp: number) =>
            row.loadPct === null || !scale ? 0 : (sp * 100) / scale;
          const details = [
            ['Committed', row.committedSp + ' SP'],
            ['Buffer', row.bufferSp + ' SP'],
            ['Stretch', row.stretchSp + ' SP'],
            ['Total Planned', row.plannedSp + ' SP'],
            ['Forecast', forecast === null ? '—' : forecast + ' SP'],
            ['Load', load],
          ] as const;
          return (
            <tr key={row.iterationId}>
              <th scope="row">
                {row.name}
                {row.kind === 'ip' && !/\bIP\b/.test(row.name) && ' IP'}
              </th>
              <td>{row.devDaysDisplay.toFixed(1)}</td>
              <td>{forecast === null ? '—' : forecast + ' SP'}</td>
              <td>
                {row.nonStretchSp}
                {row.stretchSp > 0 && ` + ${row.stretchSp}`} SP
              </td>
              <td>
                <BriefTooltip
                  label={`${row.name}: ${details.map(([name, value]) => name + ' ' + (value === '—' ? 'not available' : value)).join(', ')}`}
                  className={s.load}
                  tip={details.map(([name, value]) => (
                    <span key={name}>
                      {name} <b>{value}</b>
                    </span>
                  ))}
                >
                  <span className={s.loadBar} data-band={row.band}>
                    <i style={{ width: share(row.nonStretchSp) + '%' }} />
                    <i
                      data-hatched
                      style={{ width: share(row.stretchSp) + '%' }}
                    />
                  </span>
                  <b data-band={row.band}>{load}</b>
                </BriefTooltip>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function CapacityBriefCard({
  capacity,
}: {
  capacity: PiBriefCapacityView;
}) {
  const [tab, setTab] = useState<'Development' | 'Raw' | 'Sprints'>(
    'Development',
  );
  return (
    <section aria-labelledby="brief-capacity" className={s.card}>
      <header>
        <h2 id="brief-capacity">
          <GlossaryTerm termId="capacity">Capacity</GlossaryTerm>
        </h2>
        <div role="group" aria-label="Capacity view" className={s.tabs}>
          {(['Development', 'Raw', 'Sprints'] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      <div key={tab} className={s.capacityBody}>
        {tab === 'Development' ? (
          <Development view={capacity.development} />
        ) : tab === 'Raw' ? (
          <Raw view={capacity.raw} />
        ) : (
          <Sprints view={capacity.sprints} />
        )}
      </div>
    </section>
  );
}
