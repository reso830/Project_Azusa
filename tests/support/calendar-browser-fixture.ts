import { expect, test as base, type APIRequestContext } from '@playwright/test';
import type { getTeamSprintCalendar } from '../../src/application/calendar/calendar-service';
import type { getAnnualHolidays } from '../../src/application/calendar/holiday-management-service';

export const calendarDates = {
  first: '2037-02-23',
  next: '2037-02-24',
  planning: '2037-02-25',
  dayOff: '2037-02-26',
  trip: '2037-02-27',
  weekend: '2037-02-28',
  remote: '2037-03-02',
  holiday: '2037-03-03',
  last: '2037-03-06',
};

type CalendarView = Awaited<ReturnType<typeof getTeamSprintCalendar>>;
export type AnnualHolidays = Awaited<ReturnType<typeof getAnnualHolidays>>;

export async function warmCalendarMutationRoutes(request: APIRequestContext) {
  const placeholderId = '00000000-0000-4000-8000-000000000000';
  const resources = [
    'absences',
    'ceremonies',
    'meetings',
    'milestones',
    'overtime',
    'holidays',
  ];
  const paths = [
    ...resources.flatMap((resource) => [
      resource,
      `${resource}/${placeholderId}`,
    ]),
    'holidays/refresh',
    `holidays/suppressions/${placeholderId}`,
  ];
  // Compile the route modules without running any mutations or requiring fixtures.
  const responses = await Promise.all(
    paths.map((path) =>
      request.fetch(`/api/calendar/${path}`, { method: 'OPTIONS' }),
    ),
  );
  for (const [index, response] of responses.entries()) {
    await expect(response, `Warm Calendar route ${paths[index]}`).toBeOK();
  }
}

export async function requestJson<T = unknown>(
  request: APIRequestContext,
  path: string,
  data?: object,
  method = data ? 'POST' : 'GET',
): Promise<T> {
  const response = await request.fetch(`/api/${path}`, {
    method,
    data,
    maxRetries: method === 'GET' ? 1 : 0,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(
    true,
  );
  return response.json();
}

async function createCalendarFixture(
  request: APIRequestContext,
  trainId: string,
) {
  const send = <T = unknown>(path: string, data: object, method?: string) =>
    requestJson<T>(request, path, data, method);
  const { id: teamId } = await send<{ id: string }>('organization/teams', {
    trainId,
    name: 'Calendar team',
  });
  const { id: offsetTeamId } = await send<{ id: string }>(
    'organization/teams',
    {
      trainId,
      name: 'Offset team',
      sprintOffsetWorkdays: 1,
    },
  );
  const { id: piId } = await send<{ id: string }>('organization/pis', {
    trainId,
    name: 'Calendar PI',
    startDate: calendarDates.first,
    endDate: '2037-04-24',
  });
  const { id: nextPiId } = await send<{ id: string }>('organization/pis', {
    trainId,
    name: 'Next calendar PI',
    startDate: '2037-04-27',
    endDate: '2037-05-08',
  });
  const sprints = [
    {
      name: 'Two-week sprint',
      startDate: calendarDates.first,
      endDate: calendarDates.last,
      weeks: 2,
    },
    {
      name: 'Three-week sprint',
      startDate: '2037-03-09',
      endDate: '2037-03-27',
      weeks: 3,
    },
    {
      name: 'Four-week sprint',
      startDate: '2037-03-30',
      endDate: '2037-04-24',
      weeks: 4,
    },
  ];
  const iterations: ((typeof sprints)[number] & { id: string })[] = [];
  for (const [pi, sprint] of [
    ...sprints.map((sprint) => [piId, sprint] as const),
    [
      nextPiId,
      {
        name: 'Next PI sprint',
        startDate: '2037-04-27',
        endDate: '2037-05-08',
        weeks: 2,
      },
    ] as const,
  ]) {
    const { name, startDate, endDate, weeks } = sprint;
    const { id } = await send<{ id: string }>(
      `organization/pis/${pi}/iterations`,
      {
        name,
        startDate,
        endDate,
        kind: 'development',
      },
    );
    iterations.push({ id, name, startDate, endDate, weeks });
  }
  const locations = await requestJson<{ id: string; code: string }[]>(
    request,
    'organization/locations',
  );
  const ph = locations.find(({ code }) => code === 'PH')!.id;
  const sg = locations.find(({ code }) => code === 'SG')!.id;
  const newMember = (
    fullName: string,
    initials: string,
    locationId: string,
    team: string,
    role = 'Team member',
    fteFactor = 1,
  ) =>
    send<{ id: string }>('organization/members', {
      fullName,
      initials,
      locationId,
      teamId: team,
      role,
      fteFactor,
    });
  const { id: ana } = await newMember(
    'Ana Bautista',
    'AB',
    ph,
    teamId,
    'Team member',
    0.5,
  );
  const { id: ken } = await newMember('Ken Tan', 'KT', sg, teamId);
  await newMember('Sofia Lim', 'SL', ph, teamId, 'SM');
  await newMember('Paul Ong', 'PO', sg, teamId, 'PO');
  await newMember('Ari Santos', 'AS', ph, offsetTeamId);

  const query = (iterationId = iterations[0]!.id, team = teamId, pi = piId) =>
    new URLSearchParams({ teamId: team, piId: pi, iterationId });
  const read = (iterationId?: string, team?: string, pi?: string) =>
    requestJson<CalendarView>(
      request,
      `calendar?${query(iterationId, team, pi)}`,
    );
  const absenceTypes = (await read()).absenceTypes;
  const absenceTypeId = (code: string) =>
    absenceTypes.find((type) => type.code === code)!.id;
  return {
    teamId,
    offsetTeamId,
    piId,
    nextPiId,
    iterations,
    ana,
    ken,
    ph,
    sg,
    query,
    read,
    absenceTypeId,
    send,
  };
}

type Fixture = Awaited<ReturnType<typeof createCalendarFixture>>;

export async function populateCalendar(fixture: Fixture) {
  const {
    teamId,
    ana,
    sg,
    iterations: [first],
    absenceTypeId,
    send,
  } = fixture;
  await send('calendar/absences', {
    memberId: ana,
    absenceTypeId: absenceTypeId('AL'),
    date: calendarDates.dayOff,
    portion: 'full',
    planned: true,
  });
  await send('calendar/ceremonies', {
    teamId,
    iterationId: first!.id,
    isRecurringDaily: false,
    date: calendarDates.planning,
    name: 'Sprint planning',
    durationMinutes: 120,
  });
  await send('calendar/meetings', {
    teamId,
    date: calendarDates.next,
    name: 'ART sync',
    durationMinutes: 30,
    wholeTeam: true,
  });
  await send('calendar/milestones', {
    teamId,
    date: calendarDates.planning,
    name: 'Release code freeze',
  });
  const { holiday } = await send<{ holiday: { id: string } }>(
    'calendar/holidays',
    {
      locationId: sg,
      date: calendarDates.holiday,
      name: 'Calendar fixture day',
      portion: 'half',
      source: 'company',
      confirmed: false,
    },
  );
  return holiday;
}

export const calendarTest = base.extend<{
  calendar: Fixture & { train: string };
}>({
  calendar: async ({ request, page }, provide, info) => {
    const external: string[] = [];
    page.setDefaultTimeout(12_000);
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === 'http://127.0.0.1:3100')
        return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    await page.routeWebSocket('**/*', (socket) => {
      if (new URL(socket.url()).host === '127.0.0.1:3100')
        return socket.connectToServer();
      external.push(socket.url());
      return socket.close();
    });
    const retry = info.retry ? ` ${info.retry + 1}` : '';
    const fixtureName = info.title.startsWith('F020 ')
      ? `F020 ${info.testId.slice(-8)}`
      : info.title.split(' ')[0];
    const train = `${fixtureName} calendar ART${retry}`;
    const { id } = await requestJson<{ id: string }>(
      request,
      'organization/trains',
      { name: train },
    );
    try {
      await provide({ ...(await createCalendarFixture(request, id)), train });
      expect(external).toEqual([]);
    } finally {
      await requestJson(
        request,
        `organization/trains/${id}`,
        { recordStatus: 'archived' },
        'PATCH',
      );
    }
  },
});
