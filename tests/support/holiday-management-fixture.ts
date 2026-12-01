import type { APIRequestContext } from '@playwright/test';
import { getServerTodayIsoDate } from '../../src/domain/calendar/iso-week';
import { requestJson } from './calendar-browser-fixture';

export async function createHolidayMonthPis(
  request: APIRequestContext,
  trainId: string,
) {
  const today = getServerTodayIsoDate();
  const year = Number(today.slice(0, 4));
  const adjacent = new Date(`${today}T00:00:00Z`);
  adjacent.setUTCDate(adjacent.getUTCDate() + (today.endsWith('-01') ? 1 : -1));
  const adjacentDate = adjacent.toISOString().slice(0, 10);
  const month = adjacent.toLocaleString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  });
  const current = `PI-${year}.1`;
  const other = `PI-${year}.2`;
  for (const [name, date] of [
    [current, today],
    [other, adjacentDate],
  ] as const) {
    await requestJson(request, 'organization/pis', {
      trainId,
      name,
      startDate: date,
      endDate: date,
    });
  }
  return { year, month, current, other, trainId };
}
