import {
  computeIsoCalendarWeek,
  resolveSupportedTimeZone,
} from '../calendar/iso-week';
import type { MemberRole } from '../organization/roles';
import type { WEEK_STARTS_ON } from './schemas';

export function resolveStartupHref(startupScreen?: string | null) {
  return startupScreen === 'calendar' ? '/calendar' : '/capacity';
}

function relativeLuminance(color: string) {
  const linearChannel = (index: number) => {
    const channel = Number.parseInt(color.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linearChannel(1) +
    0.7152 * linearChannel(3) +
    0.0722 * linearChannel(5)
  );
}

const darkInk = '#1A1B22';
const darkInkLuminance = relativeLuminance(darkInk);

export function resolveAvatarInk(hexColor: string) {
  const background = relativeLuminance(hexColor);
  const whiteContrast = 1.05 / (background + 0.05);
  if (whiteContrast >= 4.5) return '#FFFFFF';
  if ((background + 0.05) / (darkInkLuminance + 0.05) >= 4.5) return darkInk;
  return '#000000';
}

const roleLabels: Record<MemberRole, string> = {
  SM: 'Scrum Master',
  PO: 'Product Owner',
  RTE: 'Release Train Engineer',
  Admin: 'Admin',
  'Team member': 'Team member',
};

export function formatMemberRoleLabel(role: MemberRole): string {
  return roleLabels[role];
}

export function formatProfileMenuSubtitle(
  role: MemberRole,
  teamName?: string | null,
): string {
  const roleLabel = formatMemberRoleLabel(role);
  return teamName ? `${roleLabel} · ${teamName}` : roleLabel;
}

export function normalizeDetectedTimeZone(tz?: string | null): string {
  return resolveSupportedTimeZone(tz) ?? 'UTC';
}

const weekdaysFromSunday = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
] as const;

export function buildMiniCalendarMonth(
  year: number,
  month: number,
  weekStartsOn: (typeof WEEK_STARTS_ON)[number],
  todayIso: string,
) {
  const firstDay = new Date(Date.UTC(year, month - 1));
  const weekStart = weekStartsOn === 'monday' ? 1 : 0;
  const leadingDays = (firstDay.getUTCDay() - weekStart + 7) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weekCount = Math.ceil((leadingDays + daysInMonth) / 7);
  const weekdays = [
    ...weekdaysFromSunday.slice(weekStart),
    ...weekdaysFromSunday.slice(0, weekStart),
  ];
  const weeks = Array.from({ length: weekCount }, (_, week) => {
    const rowStart = 1 - leadingDays + week * 7;
    // The Monday in each row determines its ISO CW, including Sunday-first rows.
    const { isoWeek, isoYear } = computeIsoCalendarWeek(
      year,
      month,
      rowStart + 1 - weekStart,
    );
    const days = Array.from({ length: 7 }, (_, column) => {
      const day = new Date(Date.UTC(year, month - 1, rowStart + column));
      const date = day.toISOString().slice(0, 10);
      return {
        date,
        dayOfMonth: day.getUTCDate(),
        isInMonth: day.getUTCMonth() === month - 1,
        isToday: date === todayIso,
      };
    });
    return {
      isoWeek,
      isoYear,
      cwLabel: `CW${String(isoWeek).padStart(2, '0')}`,
      days,
    };
  });
  return { weekdays, weeks };
}
