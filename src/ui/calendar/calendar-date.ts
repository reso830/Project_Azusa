const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const weekdayDate = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatCalendarDate(isoDate: string, withWeekday = false) {
  return (withWeekday ? weekdayDate : shortDate).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

export function formatCalendarDateRange(start: string, end: string) {
  return shortDate.formatRange(
    new Date(`${start}T00:00:00Z`),
    new Date(`${end}T00:00:00Z`),
  );
}
