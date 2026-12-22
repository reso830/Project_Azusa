import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { sprintDisplayName } from '@/domain/organization/cadence';
import { LoadPill } from './CapacitySummaryHeader';
import type { getTeamPiCapacity } from '@/application/capacity/capacity-service';
import Link from 'next/link';
import type { CapacityMutation } from './CapacityPlannerWorkspace';
import { useLayoutEffect, useRef, useState } from 'react';
import type { TeamPiCapacityView } from '../../domain/capacity/types';
import {
  capacityDates,
  capacityNumber,
  ForecastBreakdown,
} from './BreakdownPopover';
import styles from './capacity.module.css';

export function capacityColumns(view: TeamPiCapacityView) {
  return [
    {
      id: view.pi.id,
      title: view.pi.name,
      dates: capacityDates(view.pi.startDate, view.pi.endDate),
      sprint: undefined,
    },
    ...view.iterations.map((sprint) => ({
      id: sprint.iterationId,
      title: sprintDisplayName(sprint),
      dates: capacityDates(sprint.scheduledStartDate, sprint.scheduledEndDate),
      sprint,
    })),
  ];
}

export function CapacityColumnWidths({
  ids,
  expanded,
  minWidth,
}: {
  ids: string[];
  expanded?: string;
  minWidth: number;
}) {
  const group = useRef<HTMLTableColElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  useLayoutEffect(() => {
    const viewport = group.current?.closest(`.${styles.scroll}`);
    if (!viewport) return;
    const measure = () => setViewportWidth(viewport.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  const weight = ids.length + (expanded && ids.includes(expanded) ? 1.8 : 0);
  const available = Math.max(viewportWidth, minWidth) - 300;
  const widths: number[] = [];
  let units = 0;
  for (const id of ids) {
    const left = Math.round((available * units) / weight);
    units += id === expanded ? 2.8 : 1;
    const right = Math.round((available * units) / weight);
    widths.push(right - left);
  }
  return (
    <colgroup ref={group}>
      <col style={{ width: 300 }} />
      {ids.map((id, index) => (
        <col key={id} style={{ width: widths[index] }} />
      ))}
    </colgroup>
  );
}

export function capacityTableWidth(
  columnCount: number,
  expanded?: string,
  categories = 0,
) {
  const units = columnCount + (expanded ? 1.8 : 0);
  return Math.ceil(
    300 + units * Math.max(102, expanded ? ((3 + categories) * 52) / 2.8 : 0),
  );
}

export function TeamAllocationMatrix({
  view,
  expanded,
  busy,
  mutate,
}: {
  view: TeamPiCapacityView;
  expanded?: string;
  busy: boolean;
  mutate: CapacityMutation;
}) {
  const columns = capacityColumns(view);
  const { allocation, overheadCategories } = view;
  const archived =
    (
      allocation as Partial<
        Awaited<ReturnType<typeof getTeamPiCapacity>>['allocation']
      >
    ).archivedPlannedCategories ?? [];
  const [draft, setDraft] = useState<Record<string, string>>();
  const activeCategory = useRef<string>(undefined);
  const query = { teamId: view.team.id, piId: view.pi.id };
  const values = allocation.rows.map(({ categoryId, effectivePct }) => ({
    categoryId,
    value: draft?.[categoryId] ?? String(effectivePct),
  }));
  const total = values.reduce((sum, { value }) => sum + Number(value), 0);
  const valid =
    total === 100 &&
    values.every(
      ({ value }) => /^\d{1,3}$/.test(value) && Number(value) <= 100,
    );
  const editable = !view.readOnly && allocation.rows.length > 0;
  const minWidth = capacityTableWidth(
    columns.length,
    expanded,
    overheadCategories.length,
  );
  const widths = (
    <CapacityColumnWidths
      ids={columns.map(({ id }) => id)}
      expanded={expanded}
      minWidth={minWidth}
    />
  );
  return (
    <section aria-labelledby="capacity-allocation">
      <div className={styles.sectionHeading}>
        <h2 id="capacity-allocation">Team allocation</h2>
      </div>
      {!allocation.isValid && (
        <p className={styles.warning} role="status">
          {allocation.artConfigStatus === 'not_configured'
            ? 'No development categories configured.'
            : `${allocation.hasDriftWarning ? 'Drift warning' : 'Invalid allocation'} · Development categories total ${allocation.effectiveTotalPct}% (100% required).`}
        </p>
      )}
      <form
        aria-label={draft ? 'Edit PI allocation' : undefined}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!editable || !draft || !valid || busy) return;
          const saved = await mutate('/api/categories/allocations', 'PUT', {
            ...query,
            overrides: values.map(({ categoryId, value }) => ({
              categoryId,
              overridePct: Number(value),
            })),
          });
          if (saved) setDraft(undefined);
        }}
      >
        <div
          className={styles.scroll}
          role="region"
          aria-label="Team allocation matrix"
          tabIndex={0}
        >
          <table
            className={`${styles.table} ${styles.allocationTable}`}
            style={{ minWidth }}
          >
            {widths}
            <thead>
              <tr>
                <th scope="col">
                  <Link
                    className={styles.tableAction}
                    href="/settings/art/work-categories"
                    aria-label="Category · Manage Work categories"
                    title="Manage Work categories"
                  >
                    Category
                  </Link>
                  <small>Planned / budget SP</small>
                </th>
                {columns.map(({ id, title, dates, sprint }) => (
                  <th
                    key={id}
                    scope="col"
                    className={sprint?.isCurrent ? styles.current : undefined}
                  >
                    {title}
                    <small>{dates}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className={styles.forecast}>
                <th scope="row">
                  <GlossaryTerm termId="forecast-sp">Forecast SP</GlossaryTerm>{' '}
                  {allocation.isValid && <small> · 100%</small>}
                </th>
                {columns.map(({ id, title, sprint }) => (
                  <td key={id}>
                    <ForecastBreakdown
                      view={view}
                      label={title}
                      sprint={sprint}
                    />
                  </td>
                ))}
              </tr>
              {allocation.rows.map((category) => (
                <tr key={category.categoryId}>
                  <th scope="row">
                    <div
                      className={styles.categoryLabel}
                      style={{ borderColor: category.color }}
                    >
                      <span>
                        {category.name}
                        <small>
                          {category.source === 'unallocated_in_pi'
                            ? 'Added after PI created'
                            : `ART default ${category.artDefaultPct}%`}
                        </small>
                      </span>
                      {editable && draft ? (
                        <span className={styles.allocationField}>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            required
                            disabled={busy}
                            aria-label={category.name}
                            ref={(input) => {
                              if (
                                input &&
                                activeCategory.current === category.categoryId
                              ) {
                                activeCategory.current = undefined;
                                input.focus({ preventScroll: true });
                              }
                            }}
                            value={
                              draft[category.categoryId] ??
                              String(category.effectivePct)
                            }
                            onChange={(event) =>
                              setDraft({
                                ...draft,
                                [category.categoryId]: event.target.value,
                              })
                            }
                          />
                          %
                        </span>
                      ) : editable ? (
                        <button
                          type="button"
                          aria-label={`Adjust ${category.name} allocation, ${category.effectivePct}%`}
                          title="Adjust allocation"
                          className={`${styles.allocationPct} ${category.source === 'override' ? styles.overrideChip : styles.inheritedPct}`}
                          disabled={busy}
                          onClick={() => {
                            activeCategory.current = category.categoryId;
                            setDraft({});
                          }}
                        >
                          {category.effectivePct}%
                        </button>
                      ) : (
                        <span
                          className={
                            category.source === 'override'
                              ? styles.overrideChip
                              : styles.inheritedPct
                          }
                        >
                          {category.effectivePct}%
                        </span>
                      )}
                    </div>
                  </th>
                  {[
                    category.piBudgetSpDisplay,
                    ...category.byIteration.map((item) => item.budgetSpDisplay),
                  ].map((budget, index) => (
                    <td key={columns[index]?.id}>
                      <strong>
                        {(index
                          ? category.byIteration[index - 1]?.plannedSp
                          : category.piPlannedSp) ?? '—'}
                      </strong>{' '}
                      <small>/ {capacityNumber(budget)}</small>
                    </td>
                  ))}
                </tr>
              ))}
              {archived.map((row) => (
                <tr key={row.categoryId}>
                  <th scope="row">
                    <span
                      style={{
                        borderLeft: '4px solid ' + row.color,
                        paddingLeft: 8,
                      }}
                    >
                      {row.categoryName} · Archived
                    </span>
                  </th>
                  <td>{row.piPlannedSp} / —</td>
                  {view.iterations.map((i) => (
                    <td key={i.iterationId}>
                      {row.byIteration.find(
                        (x) => x.iterationId === i.iterationId,
                      )?.plannedSp ?? 0}{' '}
                      / —
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">
                  <div className={styles.rowSplit}>
                    <GlossaryTerm termId="planned-sp">Planned SP</GlossaryTerm>
                    {allocation.isValid && (
                      <span className={styles.valid}>
                        <KumikoIcon name="check" size={13} /> Total 100%
                      </span>
                    )}
                  </div>
                </th>
                {columns.map(({ id, sprint }) => (
                  <td key={id}>
                    <strong>
                      {(sprint ? sprint.plannedSp : view.kpi.plannedSp) ?? '—'}
                    </strong>{' '}
                    <small>
                      /{' '}
                      {capacityNumber(
                        sprint
                          ? sprint.forecastSpDisplay
                          : view.kpi.piForecastSpDisplay,
                      )}
                    </small>{' '}
                    <LoadPill
                      planned={sprint ? sprint.plannedSp : view.kpi.plannedSp}
                      forecast={
                        sprint
                          ? sprint.forecastSpDisplay
                          : view.kpi.piForecastSpDisplay
                      }
                    />
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        {editable && draft && (
          <div className={styles.allocationEditor}>
            <p className={valid ? styles.valid : styles.warning} role="status">
              {valid ? (
                <>
                  Development total 100% <KumikoIcon name="check" size={13} />
                </>
              ) : (
                `Development total ${total}% (100% required)`
              )}
            </p>
            <div className={styles.allocationActions}>
              <button
                type="button"
                className={styles.secondary}
                disabled={busy}
                onClick={async () => {
                  if (
                    await mutate(
                      '/api/categories/allocations?' +
                        new URLSearchParams(query),
                      'DELETE',
                    )
                  )
                    setDraft(undefined);
                }}
              >
                Reset to Team defaults
              </button>
              <button
                type="button"
                className={styles.secondary}
                disabled={busy}
                onClick={() => setDraft(undefined)}
              >
                Cancel
              </button>
              <button className={styles.primary} disabled={!valid || busy}>
                Save PI allocation
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
