import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { getTeamSprintCalendar } from '../../application/calendar/calendar-service';
import styles from './calendar.module.css';

export type CalendarView = Awaited<ReturnType<typeof getTeamSprintCalendar>>;
export type CalendarMutation = (
  path: string,
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  body?: object,
) => Promise<boolean>;
export const hourText = (value: number | null) =>
  value === null
    ? '—'
    : new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(value);
export const sprintEquation =
  'max(0, (Days − Leaves) × FTE − Overhead) + Planned OT = Dev';
export const warningText = {
  over_deducted: 'Overhead deductions exceed available capacity',
} as const;

function luminance(color: string) {
  const channels = color
    .slice(1)
    .match(/../g)!
    .map((part) => {
      const channel = parseInt(part, 16) / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    });
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
}

export function markerInk(color: string) {
  return luminance(color) > 0.179 ? '#000000' : '#FFFFFF';
}

const prototypeTints: Record<string, string> = {
  '#C00000': '#FFC8C8',
  '#C55A11': '#FBE5D6',
  '#BF9000': '#FFE699',
  '#7030A0': '#FFC8FF',
};

export const overtimeColor = '#FF9090';
export const cancelledColor = '#BFBFBF';

function mixMarkerColor(color: string, weight: number, base: number) {
  return (
    '#' +
    color
      .slice(1)
      .match(/../g)!
      .map((part) =>
        Math.round(parseInt(part, 16) * weight + base * (1 - weight))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

export function absenceAppearance(color: string, planned: boolean) {
  if (!planned) return { fill: color, ink: markerInk(color) };
  const tint =
    prototypeTints[color.toUpperCase()] ?? mixMarkerColor(color, 0.22, 255);
  const maxInkLuminance = (luminance(tint) + 0.05) / 4.5 - 0.05;
  let ink = color;
  for (let step = 19; luminance(ink) > maxInkLuminance; step--)
    ink = mixMarkerColor(color, step / 20, 0);
  return { fill: tint, ink };
}

type Cell = CalendarView['members'][number]['dailyCells'][number];
type Marker = {
  code: string;
  kind: string;
  fill: string;
  ink: string;
  estimated?: boolean;
};

function markersFor(
  cell: Cell,
  weekend: boolean,
  catalog: Map<string, CalendarView['absenceTypes'][number]>,
) {
  const markers: Marker[] = [];
  if (cell.holiday && !weekend)
    markers.push({
      code: 'HOL',
      kind: 'holiday',
      fill: '#C5E0B4',
      ink: '#385723',
      estimated: !cell.holiday.confirmed,
    });
  for (const absence of [...cell.absences].sort(
    (a, b) =>
      Number(a.status === 'cancelled') - Number(b.status === 'cancelled'),
  )) {
    const type = catalog.get(absence.absenceTypeId);
    const code =
      absence.portion === 'full'
        ? (type?.code ?? absence.name)
        : absence.portion.toUpperCase();
    markers.push(
      absence.status === 'cancelled'
        ? { code, kind: 'cancelled', fill: cancelledColor, ink: '#000000' }
        : {
            code,
            kind: absence.planned ? 'planned' : 'unplanned',
            ...absenceAppearance(
              absence.portion === 'full'
                ? (type?.color ?? '#5F6F86')
                : '#BF9000',
              absence.planned,
            ),
          },
    );
  }
  if (cell.overtime) {
    const marker = {
      code: '+' + hourText(cell.overtime.durationMinutes / 60),
      kind: 'overtime',
      fill: overtimeColor,
      ink: '#000000',
    };
    const cancelled = markers.findIndex(({ kind }) => kind === 'cancelled');
    if (cancelled < 0) markers.push(marker);
    else markers.splice(cancelled, 0, marker);
  }
  if (cell.actualOvertime) {
    markers.push({
      code: 'A+' + hourText(cell.actualOvertime.durationMinutes / 60),
      kind: 'actual-overtime',
      fill: '#e5e5e9',
      ink: '#3f4148',
    });
  }
  return markers;
}

const dayHours = (value: number | null) =>
  value === null ? '—' : String(Math.round(value * 10) / 10);

const totalHours = (value: number | null) =>
  value === null ? '—' : value.toFixed(1);

function comparisonHours(value: number | null) {
  if (value === null || Math.abs(value) < 0.05)
    return { text: '—', direction: undefined };
  return value < 0
    ? { text: `−${Math.abs(value).toFixed(1)}`, direction: 'down' }
    : { text: `+${value.toFixed(1)}`, direction: 'up' };
}

const monthName = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: 'UTC',
});

export function CalendarGrid({
  view,
  hours,
  openCell,
  openMilestone,
}: {
  view: CalendarView;
  hours: boolean;
  openCell: (memberId: string, date: string) => void;
  openMilestone: (date: string) => void;
}) {
  const { days, isoWeeks, members, iteration, commitments, readOnly } = view;
  const compares = hours ? (['pi', 'sprint'] as const) : [];
  const compact = iteration.compact;
  const nameWidth = compact ? 118 : 190;
  const totalWidth = compact ? 48 : 56;
  const comparisonWidths = compares.map((kind) =>
    kind === 'pi' ? (compact ? 48 : 64) : compact ? 52 : 72,
  );
  const summaryWidths = hours ? [totalWidth, ...comparisonWidths] : [];
  const totals = summaryWidths.length;
  const summaryWidth = summaryWidths.reduce((sum, width) => sum + width, 0);
  const minWidth = Math.max(
    760,
    nameWidth + days.length * (compact ? 23 : 29) + summaryWidth,
  );
  const workdays = days.filter((day) => !day.isWeekend).length;
  const units = workdays + (days.length - workdays) * 0.55;
  const scroll = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = scroll.current!;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    setWidth(element.clientWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const tableWidth = Math.max(minWidth, width);
  const columns = days.length + totals + 1;
  const availableWidth =
    tableWidth - nameWidth - summaryWidth - (columns + 1) * 4;
  const weight = (isWeekend: boolean) =>
    (availableWidth * (isWeekend ? 0.55 : 1)) / units;
  const todayIndex = days.findIndex(({ isToday }) => isToday);
  const weeks: ((typeof isoWeeks)[number] & { current: boolean })[] = [];
  let weekStart = 0;
  for (const week of isoWeeks) {
    const current =
      todayIndex >= weekStart && todayIndex < weekStart + week.span;
    weeks.push({ ...week, current });
    weekStart += week.span;
  }
  const catalog = new Map(view.absenceTypes.map((type) => [type.id, type]));
  const overheadTitle = (hours: number, clamped: boolean) =>
    `Sprint overhead (unscaled hours; deducted after FTE) · ${hours} h. ${clamped ? 'Capacity was clamped to zero before overtime. ' : ''}${sprintEquation}`;
  return (
    <div
      ref={scroll}
      className={styles.gridScroll}
      role="region"
      aria-label="Calendar grid scroll area"
      tabIndex={0}
    >
      <table
        aria-label="Sprint calendar"
        className={styles.grid}
        data-empty={!members.length}
        style={{ width: tableWidth }}
      >
        <colgroup>
          <col style={{ width: nameWidth }} />
          {days.map((day) => (
            <col key={day.date} style={{ width: weight(day.isWeekend) }} />
          ))}
          {summaryWidths.map((width, index) => (
            <col key={index} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td />
            {weeks.map((week) => (
              <th
                key={`${week.isoYear}/${week.isoWeek}`}
                className={styles.week}
                data-current={week.current}
                colSpan={week.span}
              >
                {week.isoWeek}
              </th>
            ))}
            {totals > 0 && <td colSpan={totals} />}
          </tr>
          <tr>
            <th scope="col">
              <span className={styles.srOnly}>Member</span>
            </th>
            {days.map((day, index) => {
              const names = [
                ...day.milestones,
                ...day.ceremonies,
                ...view.meetings.filter(({ date }) => date === day.date),
              ].map(({ name }) => name);
              const title = [day.date, ...names].join(' · ');
              const dateId = `calendar-date-${day.date}`;
              const value = (
                <span className={styles.dayValue} id={`${dateId}-value`}>
                  <small data-month={index === 0 || day.date.endsWith('-01')}>
                    {index === 0 || day.date.endsWith('-01')
                      ? monthName
                          .format(new Date(day.date + 'T00:00:00Z'))
                          .toUpperCase()
                      : day.dayOfWeek}
                  </small>{' '}
                  <span>{Number(day.date.slice(-2))}</span>
                </span>
              );
              const tone = day.milestones.length
                ? 'milestone'
                : day.isToday
                  ? 'today'
                  : day.hasCeremony
                    ? 'event'
                    : day.isWeekend
                      ? 'weekend'
                      : '';
              return (
                <th
                  key={day.date}
                  scope="col"
                  data-date={day.date}
                  data-today={day.isToday}
                  className={day.isMonthBoundary ? styles.monthEdge : undefined}
                  title={title}
                >
                  {!day.isWeekend && !readOnly ? (
                    <button
                      type="button"
                      aria-labelledby={`${dateId}-context ${dateId}-value`}
                      title={title}
                      className={styles.dayHeader}
                      data-tone={tone}
                      onClick={() => openMilestone(day.date)}
                    >
                      <span id={`${dateId}-context`} className={styles.srOnly}>
                        Milestones for {day.date}
                      </span>
                      {value}
                    </button>
                  ) : (
                    <span className={styles.dayHeader} data-tone={tone}>
                      {value}
                    </span>
                  )}
                </th>
              );
            })}
            {hours && (
              <th scope="col" className={styles.totalHead}>
                Dev
              </th>
            )}
            {compares.map((kind) => (
              <th
                key={kind}
                scope="col"
                className={styles.totalHead}
                title={`Difference from the ${kind === 'pi' ? 'PI' : 'Sprint'} commitment`}
              >
                vs{compact ? <br /> : ' '}
                {kind === 'pi' ? 'PI' : 'Sprint'}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.memberId} data-member={member.memberId}>
              <th scope="row" className={styles.person}>
                <span className={styles.personName} title={member.fullName}>
                  {member.nickname ||
                    (compact
                      ? member.fullName.split(/\s+/)[0]
                      : member.fullName)}
                </span>
                {hours && !member.contributesToDevCapacity && (
                  <span className={styles.role}>{member.role}</span>
                )}
                <span className={styles.loc} title={member.location.name}>
                  {member.location.code}
                </span>
              </th>
              {member.dailyCells.map((cell, index) => {
                const day = days[index]!;
                const label = `${member.fullName} · ${cell.date}`;
                const labelId = `calendar-${member.memberId}-${cell.date}`;
                const dayWarnings = cell.warnings.map(
                  (warning) => warningText[warning],
                );
                const descriptions = [
                  cell.holiday &&
                    `${cell.holiday.name}${cell.holiday.confirmed ? '' : ' (est.)'}`,
                  ...cell.absences.map(
                    (absence) =>
                      `${absence.name} (${absence.status === 'cancelled' ? 'cancelled' : absence.planned ? 'planned' : 'unplanned'})${absence.note ? ': ' + absence.note : ''}`,
                  ),
                  cell.overtime &&
                    `Planned overtime +${hourText(cell.overtime.durationMinutes / 60)} h`,
                  cell.actualOvertime &&
                    `Actual overtime +${hourText(cell.actualOvertime.durationMinutes / 60)} h`,
                  ...dayWarnings,
                ].filter(Boolean);
                const [primary, ...secondary] = markersFor(
                  cell,
                  day.isWeekend,
                  catalog,
                );
                const hasHours = !day.isWeekend || Boolean(cell.overtime);
                const contents = hours ? (
                  <>
                    {hasHours && dayHours(cell.devHours)}
                    {dayWarnings.length > 0 && (
                      <>
                        <sup>!</sup>
                        <span className={styles.srOnly}>
                          {' '}
                          {dayWarnings.join('. ')}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {primary?.estimated ? (
                      <span>
                        {primary.code}{' '}
                        <span className={styles.estimated}>est.</span>
                      </span>
                    ) : (
                      (primary?.code ??
                      (!cell.assigned && !day.isWeekend ? '—' : ''))
                    )}
                    {secondary.length > 0 && (
                      <span
                        className={styles.secondaryMarker}
                        style={{
                          background: secondary[0]!.fill,
                          color: secondary[0]!.ink,
                        }}
                      >
                        {secondary[0]!.code}
                        {secondary.length > 1 ? '…' : ''}
                      </span>
                    )}
                  </>
                );
                const hoursTitle =
                  cell.devHours === null
                    ? 'No development capacity'
                    : cell.devHours + ' hours';
                const details = hours
                  ? [hoursTitle, ...descriptions]
                  : descriptions;
                const tone = day.isWeekend
                  ? 'weekend'
                  : !cell.assigned
                    ? 'unassigned'
                    : day.isToday
                      ? 'today'
                      : 'weekday';
                const tint = primary
                  ? ({
                      '--cell-fill': primary.fill,
                      '--cell-ink': primary.ink,
                    } as CSSProperties)
                  : undefined;
                return (
                  <td
                    key={cell.date}
                    data-today={day.isToday}
                    className={
                      day.isMonthBoundary ? styles.monthEdge : undefined
                    }
                    title={[label, ...details].join(' · ')}
                  >
                    {cell.assigned && !readOnly ? (
                      <button
                        type="button"
                        aria-labelledby={`${labelId}-context ${labelId}-value`}
                        title={details.join(' · ') || undefined}
                        className={styles.cell}
                        data-tone={tone}
                        data-marker={primary?.kind}
                        data-markers-mode={hours ? 'hours' : 'days'}
                        style={tint}
                        onClick={() => openCell(member.memberId, cell.date)}
                      >
                        <span
                          className={styles.srOnly}
                          id={`${labelId}-context`}
                        >
                          {label}
                        </span>
                        <span
                          className={styles.cellValue}
                          id={`${labelId}-value`}
                        >
                          {contents}
                        </span>
                      </button>
                    ) : (
                      <span
                        className={styles.cell}
                        data-tone={tone}
                        data-marker={primary?.kind}
                        data-markers-mode={hours ? 'hours' : 'days'}
                        style={tint}
                      >
                        {contents}
                      </span>
                    )}
                  </td>
                );
              })}
              {hours && (
                <td
                  className={styles.total}
                  title={[
                    member.sprintDevHours !== null &&
                      member.sprintDevHours + ' hours',
                    overheadTitle(
                      member.sprintOverheadHours,
                      member.warnings.includes('over_deducted'),
                    ),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  data-value={member.sprintDevHours ?? undefined}
                >
                  {totalHours(member.sprintDevHours)}
                  {member.warnings.map((warning) => (
                    <sup
                      key={warning}
                      title={warningText[warning]}
                      aria-label={warningText[warning]}
                    >
                      !
                    </sup>
                  ))}
                </td>
              )}
              {compares.map((kind) => {
                const isNew =
                  commitments[kind].committed &&
                  (kind === 'pi'
                    ? member.isNewSincePiCommitment
                    : member.isNewSinceSprintCommitment);
                const difference =
                  kind === 'pi' ? member.vsPiHours : member.vsSprintHours;
                const comparison = comparisonHours(difference);
                return (
                  <td
                    className={styles.comparison}
                    data-direction={comparison.direction}
                    key={kind}
                    title={
                      difference === null && !isNew
                        ? `No ${kind === 'pi' ? 'PI' : 'Sprint'} commitment for this Sprint`
                        : difference === null
                          ? undefined
                          : difference + ' hours'
                    }
                  >
                    {isNew ? 'New' : comparison.text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {hours && (
          <tfoot>
            <tr>
              <th scope="row" className={styles.person}>
                Team
              </th>
              {view.teamDailyTotals.map((day, index) => {
                const model = days[index]!;
                return (
                  <td
                    key={day.date}
                    className={
                      model.isMonthBoundary ? styles.monthEdge : undefined
                    }
                  >
                    <span
                      className={`${styles.cell} ${styles.teamDay}`}
                      data-tone={model.isWeekend ? 'weekend' : undefined}
                      title={day.devHours + ' hours'}
                    >
                      {model.isWeekend && day.devHours === 0
                        ? ''
                        : dayHours(day.devHours)}
                    </span>
                  </td>
                );
              })}
              <td
                className={styles.total}
                data-value={view.teamSprintDevHours}
                title={`Team Dev h = Σ Member Dev h (clamped per Member before summing). Sprint overhead · ${view.teamSprintOverheadHours} h.${
                  members.some((member) =>
                    member.warnings.includes('over_deducted'),
                  )
                    ? ' Capacity was clamped to zero before overtime for at least one Member.'
                    : ''
                }`}
              >
                {totalHours(view.teamSprintDevHours)}
              </td>
              {compares.map((kind) => {
                const difference =
                  kind === 'pi' ? view.teamVsPiHours : view.teamVsSprintHours;
                const comparison = comparisonHours(difference);
                return (
                  <td
                    className={styles.comparison}
                    data-direction={comparison.direction}
                    key={kind}
                    title={
                      difference === null ? undefined : difference + ' hours'
                    }
                  >
                    {comparison.text}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
