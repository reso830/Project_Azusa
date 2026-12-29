import { getWorkdayMinutes } from './engine';
import { calculateLoad } from './load';
import type {
  LoadResult,
  PiBriefRawCapacityView,
  TeamPiCapacityView,
} from './types';

export function computePiBriefLoad(
  planned: number,
  forecast: number | null,
): Pick<LoadResult, 'loadPct' | 'band'> {
  if (forecast === null || forecast <= 0)
    return { loadPct: null, band: 'none' };
  const { loadPct, band } = calculateLoad(planned, forecast);
  return { loadPct, band };
}

export function computePiBriefRawCapacity(
  view: TeamPiCapacityView,
): PiBriefRawCapacityView {
  const workday = getWorkdayMinutes(view.team.hoursPerDay);
  let grossMinutes = 0,
    holidayMinutes = 0,
    leaveMinutes = 0;
  let hasOverDeductedWarning = false;
  for (const { fteFactor, cells } of view.members) {
    for (const cell of cells) {
      if (cell.exclusionReason !== null) continue;
      grossMinutes += cell.scheduledMinutes * fteFactor + cell.overtimeMinutes;
      holidayMinutes += cell.holidayMinutes * fteFactor;
      leaveMinutes += cell.absenceMinutes * fteFactor;
      hasOverDeductedWarning ||= cell.hasOverDeductedWarning;
    }
  }
  const grossFteDays = grossMinutes / workday;
  const { plannedSp, piForecastSpRaw, piDevDaysRaw } = view.kpi;
  const planned =
    plannedSp !== null && piForecastSpRaw !== null && piForecastSpRaw > 0;
  const devDays = planned
    ? piDevDaysRaw * (plannedSp / piForecastSpRaw)
    : piDevDaysRaw;
  function row(key: string, label: string, color: string, days: number) {
    return {
      key,
      label,
      color,
      days,
      sharePct: grossFteDays > 0 ? (days * 100) / grossFteDays : null,
    };
  }
  const rows = [
    row(
      'dev_work',
      planned ? 'Planned development' : 'Available development',
      '#C2367E',
      devDays,
    ),
    ...view.overheadCategories
      .filter(
        (category) =>
          category.recordStatus === 'active' || category.piTotalDaysRaw > 0,
      )
      .map((category) =>
        row(
          'overhead:' + category.categoryId,
          category.name,
          category.color,
          category.piTotalDaysRaw,
        ),
      ),
    row('leaves', 'Leaves', '#FFD966', leaveMinutes / workday),
    row('holidays', 'Holidays', '#C5E0B4', holidayMinutes / workday),
  ];
  const totalUsedDays = rows.reduce((sum, item) => sum + item.days, 0);
  // Without a forecast, the gauge shows available development alone.
  const load = computePiBriefLoad(
    planned ? totalUsedDays : devDays,
    grossFteDays,
  );
  return {
    mode: planned ? 'planned_utilization' : 'available_capacity',
    label: planned ? 'Capacity utilization' : 'Available capacity',
    grossFteDays,
    totalUsedDays,
    utilizationPct: load.loadPct,
    band: planned ? load.band : 'none',
    hasOverDeductedWarning,
    rows,
  };
}
