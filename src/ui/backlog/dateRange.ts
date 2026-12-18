const monthDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
export function dateRange(start: string, end: string) {
  const from = new Date(start + 'T00:00:00Z');
  const to = new Date(end + 'T00:00:00Z');
  return `${monthDay.format(from)} – ${start.slice(0, 7) === end.slice(0, 7) ? to.getUTCDate() : monthDay.format(to)}`;
}
