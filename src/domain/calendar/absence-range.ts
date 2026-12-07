import { isWeekday } from '../organization/cadence';

export function expandMultiDayAbsenceRange({
  fromDate,
  toDate,
  assignments,
  effectiveHolidays,
}: {
  fromDate: string;
  toDate: string;
  assignments: readonly { startDate: string; endDate: string | null }[];
  effectiveHolidays: readonly { date: string; portion: 'full' | 'half' }[];
}): string[] {
  if (fromDate > toDate) return [];
  const fullHolidays = new Set(
    effectiveHolidays
      .filter(({ portion }) => portion === 'full')
      .map(({ date }) => date),
  );
  const dates: string[] = [];
  const end = new Date(`${toDate}T00:00:00Z`).getTime();
  const cursor = new Date(`${fromDate}T00:00:00Z`);
  for (; cursor.getTime() <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const date = cursor.toISOString().slice(0, 10);
    if (
      isWeekday(date) &&
      !fullHolidays.has(date) &&
      assignments.some(
        ({ startDate, endDate }) =>
          startDate <= date && (endDate === null || date <= endDate),
      )
    ) {
      dates.push(date);
    }
  }
  return dates;
}
