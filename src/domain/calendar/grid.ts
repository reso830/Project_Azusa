import { isWeekday, type TeamIterationSchedule } from '../organization/cadence';
import { computeIsoCalendarWeek } from './iso-week';

const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function buildSprintCalendarDays(
  schedule: Pick<
    TeamIterationSchedule,
    'scheduledStartDate' | 'scheduledEndDate'
  >,
  nextScheduleStartDate: string | null | undefined,
  today: string,
) {
  const { scheduledStartDate: calendarStartDate, scheduledEndDate } = schedule;
  const day = new Date(`${calendarStartDate}T00:00:00Z`);
  const end = new Date(`${scheduledEndDate}T00:00:00Z`);
  if (end.getUTCDay() === 5) {
    end.setUTCDate(end.getUTCDate() + 2);
    if (
      nextScheduleStartDate &&
      nextScheduleStartDate <= end.toISOString().slice(0, 10)
    ) {
      end.setTime(
        Date.parse(`${nextScheduleStartDate}T00:00:00Z`) - 86_400_000,
      );
    }
  }
  const calendarEndDate = end.toISOString().slice(0, 10);
  const isoWeeks: { isoYear: number; isoWeek: string; span: number }[] = [];
  const days = [];
  let scheduledWeekdays = 0;
  while (day <= end) {
    const date = day.toISOString().slice(0, 10);
    const isWeekend = !isWeekday(date);
    if (!isWeekend && date <= scheduledEndDate) scheduledWeekdays++;
    const week = computeIsoCalendarWeek(
      day.getUTCFullYear(),
      day.getUTCMonth() + 1,
      day.getUTCDate(),
    );
    const isoWeek = week.formatted.split('.')[0]!;
    const previous = isoWeeks.at(-1);
    if (previous?.isoYear === week.isoYear && previous.isoWeek === isoWeek) {
      previous.span++;
    } else {
      isoWeeks.push({ isoYear: week.isoYear, isoWeek, span: 1 });
    }
    days.push({
      date,
      dayOfWeek: weekdayNames[day.getUTCDay()]!,
      isoWeek,
      isWeekend,
      isToday: date === today,
      isMonthBoundary: day.getUTCDate() === 1 && days.length > 0,
    });
    day.setUTCDate(day.getUTCDate() + 1);
  }
  const weeksCount = Math.ceil(scheduledWeekdays / 5);
  return {
    calendarStartDate,
    calendarEndDate,
    days,
    isoWeeks,
    scheduledWeekdays,
    weeksCount,
    compact: weeksCount >= 4,
  };
}

type AbsenceType = {
  id: string;
  code: string;
  name: string;
  color: string;
  affectsCapacity: boolean;
};

export function buildDynamicCalendarKey(absenceTypes: readonly AbsenceType[]) {
  return [
    ...absenceTypes.map((type) => ({ kind: 'absence' as const, ...type })),
    { kind: 'overtime', name: 'Planned Overtime' },
    { kind: 'cancelled', name: 'Cancelled' },
    { kind: 'public_holiday', name: 'Public holiday', color: '#C5E0B4' },
    { kind: 'company_holiday', name: 'Company holiday' },
    { kind: 'weekend', name: 'Weekend', color: '#808080' },
    { kind: 'today', name: 'Today', color: '#FFFF90' },
    { kind: 'ceremony', name: 'Ceremony', color: '#F8CBAD' },
    { kind: 'milestone', name: 'Milestone', color: '#D00000' },
  ] as const;
}
