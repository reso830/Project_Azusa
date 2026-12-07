import { PGlite } from '@electric-sql/pglite';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/calendar/route';
import { POST as createAbsence } from '@/app/api/calendar/absences/route';
import {
  PATCH as updateAbsence,
  DELETE as deleteAbsence,
} from '@/app/api/calendar/absences/[id]/route';
import * as overtime from '@/app/api/calendar/overtime/route';
import * as overtimeById from '@/app/api/calendar/overtime/[id]/route';
import { POST as createCeremony } from '@/app/api/calendar/ceremonies/route';
import * as ceremony from '@/app/api/calendar/ceremonies/[id]/route';
import { POST as createMeeting } from '@/app/api/calendar/meetings/route';
import * as meeting from '@/app/api/calendar/meetings/[id]/route';
import { POST as createMilestone } from '@/app/api/calendar/milestones/route';
import * as milestone from '@/app/api/calendar/milestones/[id]/route';
import * as annual from '@/app/api/calendar/holidays/route';
import * as holiday from '@/app/api/calendar/holidays/[id]/route';
import { POST as refresh } from '@/app/api/calendar/holidays/refresh/route';
import { DELETE as restore } from '@/app/api/calendar/holidays/suppressions/[id]/route';
import {
  FoundationError,
  getCachedDbError,
  getDbContext,
} from '@/persistence/client';
import {
  absenceTypes,
  absences,
  holidays,
  iterations,
  locations,
  members,
  memberTeamAssignments,
  pis,
  plannedOvertime,
  teams,
  trains,
} from '@/persistence/schema';

const serverClock = vi.hoisted(() => ({ today: '2027-01-04' }));
vi.mock(import('../../src/domain/calendar/iso-week'), async (original) => ({
  ...(await original()),
  getServerTodayIsoDate: () => serverClock.today,
}));

vi.mock(import('../../src/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));

let client: PGlite;
let db: PgliteDatabase & { $client: PGlite };
const day = '2027-01-04';
const pathFor = (suffix: string) => `http://127.0.0.1/api/calendar${suffix}`;
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const query = (params: Record<string, string>) =>
  `?${new URLSearchParams(params)}`;

beforeAll(async () => {
  client = new PGlite();
  db = drizzle(client);
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
}, 30000);
afterAll(async () => client?.close());
beforeEach(() => {
  serverClock.today = day;
  vi.resetAllMocks();
  vi.mocked(getDbContext).mockResolvedValue({
    db,
    client,
    dbDir: '',
    backupDir: '',
    migrationsFolder: '',
    release: async () => {},
    startupBackup: { trigger: 'skipped_cold_start' },
  });
});

function request(method: string, suffix = '', body?: unknown) {
  return new Request(pathFor(suffix), {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('content-type')).toContain('application/json');
  return response.json();
}

const errorCodes = {
  400: 'VALIDATION_ERROR',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  503: 'DB_UNAVAILABLE',
} as const;
async function error(response: Response, status: keyof typeof errorCodes) {
  expect(await json(response, status)).toEqual({
    error: {
      code: errorCodes[status],
      message: expect.any(String),
      details: expect.any(Array),
    },
  });
}

async function fixture() {
  const id = crypto.randomUUID();
  const [train] = await db.insert(trains).values({ name: id }).returning();
  const trainId = train!.id;
  const [team] = await db
    .insert(teams)
    .values({ trainId, name: 'Team' })
    .returning();
  const teamId = team!.id;
  const [pi] = await db
    .insert(pis)
    .values({
      trainId,
      name: 'PI',
      startDate: day,
      endDate: '2027-01-15',
    })
    .returning();
  const piId = pi!.id;
  const [sprint] = await db
    .insert(iterations)
    .values({
      piId,
      name: 'Sprint',
      startDate: day,
      endDate: '2027-01-15',
    })
    .returning();
  const iterationId = sprint!.id;
  const [location] = await db
    .insert(locations)
    .values({
      code: id,
      name: 'Philippines',
      countryCode: 'PH',
      timeZone: 'Asia/Manila',
      calendarSource: 'Library',
    })
    .returning();
  const locationId = location!.id;
  const [member] = await db
    .insert(members)
    .values({
      locationId,
      fullName: 'Calendar Member',
      initials: 'CM',
      role: 'Team member',
    })
    .returning();
  const memberId = member!.id;
  await db
    .insert(memberTeamAssignments)
    .values({ memberId, teamId, startDate: day });
  const [type] = await db
    .insert(absenceTypes)
    .values({
      code: id,
      name: 'Leave',
      color: '#123456',
      affectsCapacity: true,
    })
    .returning();
  const leave = {
    memberId,
    absenceTypeId: type!.id,
    date: day,
    portion: 'full',
    planned: true,
  };
  const daily = {
    teamId,
    iterationId,
    name: 'Stand-up',
    date: null,
    isRecurringDaily: true,
    durationMinutes: 15,
  };
  const teamMeeting = {
    teamId,
    date: day,
    name: 'Meeting',
    durationMinutes: 30,
    wholeTeam: false,
    attendeeMemberIds: [memberId],
  };
  const company = {
    locationId,
    date: day,
    name: 'Company holiday',
    portion: 'half',
    source: 'company' as const,
    confirmed: false,
  };
  return {
    trainId,
    teamId,
    piId,
    iterationId,
    locationId,
    memberId,
    leave,
    daily,
    teamMeeting,
    company,
    params: { teamId, piId, iterationId },
  };
}

it('reads the Sprint, writes leave and overtime, and handles both repeat cancellation forms', async () => {
  const data = await fixture();
  const initial = await json(
    await GET(request('GET', query(data.params))),
    200,
  );
  expect(initial).toMatchObject({
    iteration: { iterationId: data.iterationId, calendarEndDate: '2027-01-17' },
    teamSprintDevHours: 80,
    commitments: { pi: { committed: false }, sprint: { committed: false } },
  });

  const {
    absence,
    absences: created,
    warnings,
    warningDetails,
  } = await json(
    await createAbsence(request('POST', '/absences', data.leave)),
    201,
  );
  expect(absence).toMatchObject({ memberId: data.memberId, status: 'active' });
  expect(created).toEqual([absence]);
  expect(warnings).toEqual([]);
  expect(warningDetails).toEqual([]);
  await error(
    await createAbsence(request('POST', '/absences', data.leave)),
    409,
  );
  const absencePath = `/absences/${absence.id}`;
  const patch = (body: unknown) =>
    updateAbsence(request('PATCH', absencePath, body), context(absence.id));
  const { absence: cancelled } = await json(
    await patch({ status: 'cancelled' }),
    200,
  );
  expect(cancelled.status).toBe('cancelled');
  expect(
    (await json(await patch({ status: 'cancelled' }), 200)).absence,
  ).toEqual(cancelled);
  expect(
    (await json(await patch({ status: 'cancelled', note: 'Correction' }), 200))
      .absence,
  ).toMatchObject({
    status: 'cancelled',
    date: day,
    note: 'Correction',
  });
  await error(await patch({ date: '2027-01-05' }), 409);
  for (const change of [
    { date: day },
    { absenceTypeId: data.leave.absenceTypeId },
    { portion: 'am' },
    { planned: false },
  ]) {
    await error(await patch({ status: 'cancelled', ...change }), 400);
  }

  const input = { memberId: data.memberId, date: day, durationMinutes: 90 };
  expect(
    await json(await overtime.PUT(request('PUT', '/overtime', input)), 200),
  ).toMatchObject({ overtime: { durationMinutes: 90 }, warnings: [] });
  const view = await json(await GET(request('GET', query(data.params))), 200);
  expect(view.teamSprintDevHours).toBe(81.5);
  const suffix =
    '/overtime' + query({ memberId: input.memberId, date: input.date });
  expect(
    await json(await overtime.DELETE(request('DELETE', suffix)), 200),
  ).toEqual({ deleted: true, memberId: input.memberId, date: input.date });
});

it('creates a range atomically and reports planned-only warning dates', async () => {
  const data = await fixture();
  const { memberId, absenceTypeId, portion, planned } = data.leave;
  const firstDate = '2027-01-08';
  const actualDate = '2027-01-12';
  const range = {
    memberId,
    absenceTypeId,
    portion,
    planned,
    fromDate: firstDate,
    toDate: actualDate,
    note: 'Visible to the Team',
  };
  const post = (input: unknown) =>
    createAbsence(request('POST', '/absences', input));
  await db
    .insert(holidays)
    .values({ ...data.company, date: '2027-01-11', portion: 'full' });
  await json(
    await overtime.PUT(
      request('PUT', '/overtime', {
        memberId: data.memberId,
        date: firstDate,
        durationMinutes: 60,
      }),
    ),
    200,
  );
  serverClock.today = '2027-01-13';
  await json(
    await overtime.PUT(
      request('PUT', '/overtime', {
        memberId: data.memberId,
        date: actualDate,
        kind: 'actual',
        durationMinutes: 60,
      }),
    ),
    200,
  );
  const body = await json(await post(range), 201);
  expect(body.absence).toEqual(body.absences[0]);
  expect(body.absences).toEqual([
    expect.objectContaining({ date: firstDate, note: range.note }),
    expect.objectContaining({ date: actualDate, note: range.note }),
  ]);
  expect(body.warnings).toEqual(['overlaps_planned_overtime']);
  expect(body.warningDetails).toEqual([
    { code: 'overlaps_planned_overtime', date: firstDate },
  ]);
  const conflict = await json(
    await post({ ...range, fromDate: '2027-01-07' }),
    409,
  );
  expect(conflict.error).toEqual({
    code: 'CONFLICT',
    message: expect.stringContaining(firstDate),
    details: [{ date: firstDate }, { date: actualDate }],
  });
  expect(await db.$count(absences, eq(absences.memberId, data.memberId))).toBe(
    2,
  );
  await error(
    await post({ ...range, fromDate: '2027-01-09', toDate: '2027-01-10' }),
    400,
  );
  for (const { id } of body.absences) {
    const remove = () =>
      deleteAbsence(request('DELETE', `/absences/${id}`), context(id));
    expect(await json(await remove(), 200)).toEqual({ deleted: true, id });
    await error(await remove(), 404);
  }
  expect(await db.$count(absences, eq(absences.memberId, data.memberId))).toBe(
    0,
  );
});

it('edits and deletes only the selected overtime kind while enforcing date rules', async () => {
  const data = await fixture();
  const target = { memberId: data.memberId, date: day };
  const first = { ...target, durationMinutes: 60 };
  const put = (input: unknown) =>
    overtime.PUT(request('PUT', '/overtime', input));
  const nextDay = '2027-01-05';
  const saved = await json(await put({ ...first, date: nextDay }), 200);
  const plannedId = saved.overtime.id;
  await error(await put({ ...first, durationMinutes: 45 }), 400);
  await error(await put({ ...first, date: nextDay, kind: 'actual' }), 400);
  await error(await put({ ...first, date: '2026-12-31' }), 400);
  const [legacy] = await db
    .insert(plannedOvertime)
    .values({ ...target, durationMinutes: 30 })
    .returning();
  const patch = (id: string, input: unknown) =>
    overtimeById.PATCH(request('PATCH', `/overtime/${id}`, input), context(id));
  await error(await patch(plannedId, { date: day }), 409);
  await error(await patch(plannedId, { date: '2026-12-31' }), 400);
  serverClock.today = '2027-01-06';
  const actual = await json(await put({ ...first, kind: 'actual' }), 200);
  expect(actual).toMatchObject({ overtime: { kind: 'actual' }, warnings: [] });
  expect(
    await json(await patch(legacy!.id, { note: 'Legacy edit' }), 200),
  ).toMatchObject({
    overtime: {
      ...target,
      id: legacy!.id,
      kind: 'planned',
      durationMinutes: 30,
      note: 'Legacy edit',
    },
  });
  await error(await patch(legacy!.id, { durationMinutes: 30 }), 400);
  await error(await patch(legacy!.id, { kind: 'actual' }), 400);
  await error(await patch(legacy!.id, { updatedBy: 'local:injected' }), 400);

  const deleteSlot = (kind?: string) =>
    overtime.DELETE(
      request(
        'DELETE',
        '/overtime' + query(kind ? { ...target, kind } : target),
      ),
    );
  await error(
    await overtime.DELETE(
      request('DELETE', '/overtime' + query(target), target),
    ),
    400,
  );
  expect(await json(await deleteSlot('actual'), 200)).toEqual({
    deleted: true,
    ...target,
  });
  expect(
    await db.$count(plannedOvertime, eq(plannedOvertime.id, legacy!.id)),
  ).toBe(1);
  expect(
    await db.$count(
      plannedOvertime,
      eq(plannedOvertime.id, actual.overtime.id),
    ),
  ).toBe(0);
  const secondActual = await json(await put({ ...first, kind: 'actual' }), 200);
  expect(await json(await deleteSlot(), 200)).toEqual({
    deleted: true,
    ...target,
  });
  expect(
    await db.$count(
      plannedOvertime,
      eq(plannedOvertime.id, secondActual.overtime.id),
    ),
  ).toBe(1);
  const deleteById = (id: string) =>
    overtimeById.DELETE(request('DELETE', `/overtime/${id}`), context(id));
  expect(await json(await deleteById(plannedId), 200)).toEqual({
    deleted: true,
    id: plannedId,
  });
  await error(await deleteById(plannedId), 404);
  await db
    .update(members)
    .set({ recordStatus: 'archived' })
    .where(eq(members.id, data.memberId));
  await error(await deleteById(secondActual.overtime.id), 409);
});

it('creates, changes, and removes ceremonies, meetings, and milestones through their routes', async () => {
  const data = await fixture();
  const { ceremony: daily } = await json(
    await createCeremony(request('POST', '/ceremonies', data.daily)),
    201,
  );
  await error(
    await createCeremony(request('POST', '/ceremonies', data.daily)),
    409,
  );
  const { meeting: savedMeeting } = await json(
    await createMeeting(request('POST', '/meetings', data.teamMeeting)),
    201,
  );
  const { milestone: savedMilestone } = await json(
    await createMilestone(
      request('POST', '/milestones', {
        teamId: data.teamId,
        date: day,
        name: 'Release',
      }),
    ),
    201,
  );
  expect(savedMilestone.scope).toBe('team');
  const items = [
    [ceremony, 'ceremonies', daily.id, { name: 'Daily sync' }],
    [
      meeting,
      'meetings',
      savedMeeting.id,
      { name: 'Team sync', wholeTeam: true },
    ],
    [milestone, 'milestones', savedMilestone.id, { name: 'Deploy' }],
  ] as const;
  for (const [route, path, id, body] of items) {
    const suffix = `/${path}/${id}`;
    const edited = await json(
      await route.PATCH(request('PATCH', suffix, body), context(id)),
      200,
    );
    expect(Object.values(edited)).toContainEqual(
      expect.objectContaining({ id, name: body.name }),
    );
    await error(
      await route.DELETE(request('DELETE', suffix + '?extra=yes'), context(id)),
      400,
    );
    expect(
      await json(
        await route.DELETE(request('DELETE', suffix), context(id)),
        200,
      ),
    ).toEqual({ deleted: true, id });
    await error(
      await route.DELETE(request('DELETE', suffix), context(id)),
      404,
    );
  }
});

it('scopes annual holiday locations and member counts to the selected ART', async () => {
  const scoped = await fixture();
  const other = await fixture();
  await db
    .update(memberTeamAssignments)
    .set({ startDate: '2000-01-01' })
    .where(
      inArray(memberTeamAssignments.memberId, [
        scoped.memberId,
        other.memberId,
      ]),
    );
  const { holiday } = await json(
    await annual.POST(request('POST', '/holidays', scoped.company)),
    201,
  );
  await json(
    await annual.POST(request('POST', '/holidays', other.company)),
    201,
  );

  const annualPath = '/holidays?year=2027';
  const scopedAnnual = await json(
    await annual.GET(request('GET', `${annualPath}&trainId=${scoped.trainId}`)),
    200,
  );
  expect(scopedAnnual.locations).toEqual([
    expect.objectContaining({ id: scoped.locationId, memberCount: 1 }),
  ]);
  expect(scopedAnnual.holidays).toEqual([holiday]);
  expect(scopedAnnual.totalCount).toBe(1);

  const globalAnnual = await json(
    await annual.GET(request('GET', annualPath)),
    200,
  );
  expect(globalAnnual.holidays).toEqual(expect.arrayContaining([holiday]));
  expect(globalAnnual.locations).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: scoped.locationId }),
      expect.objectContaining({ id: other.locationId }),
    ]),
  );
});

it('reads annual holidays, edits a library override, suppresses it, refreshes, and restores', async () => {
  const data = await fixture();
  const { holiday: company } = await json(
    await annual.POST(request('POST', '/holidays', data.company)),
    201,
  );
  const refreshRequest = () =>
    request('POST', '/holidays/refresh', {
      year: 2027,
      locationId: data.locationId,
    });
  await json(await refresh(refreshRequest()), 200);
  const [library] = await db
    .select()
    .from(holidays)
    .where(
      and(
        eq(holidays.locationId, data.locationId),
        eq(holidays.date, '2027-01-01'),
        eq(holidays.source, 'library'),
      ),
    );
  const libraryPath = `/holidays/${library!.id}`;
  const { holiday: manual, createdManualOverride } = await json(
    await holiday.PATCH(
      request('PATCH', libraryPath, { name: 'Observed' }),
      context(library!.id),
    ),
    200,
  );
  expect(createdManualOverride).toBe(true);
  expect(manual.source).toBe('manual');
  const manualPath = `/holidays/${manual.id}`;
  await error(
    await holiday.DELETE(
      request('DELETE', manualPath + '?suppressLibrary=maybe'),
      context(manual.id),
    ),
    400,
  );
  expect(
    await json(
      await holiday.DELETE(
        request('DELETE', manualPath + '?suppressLibrary=true'),
        context(manual.id),
      ),
      200,
    ),
  ).toMatchObject({
    deleted: true,
    suppressedLibraryHoliday: true,
    revertedToLibrary: false,
  });
  const annualPath = '/holidays?year=2027';
  const listed = await json(await annual.GET(request('GET', annualPath)), 200);
  const suppression = listed.suppressions.find(
    (row: { locationId: string }) => row.locationId === data.locationId,
  );
  expect(suppression).toMatchObject({ originalDate: '2027-01-01' });
  expect(listed.holidays).toContainEqual(
    expect.objectContaining({ id: company.id }),
  );
  expect(listed.holidays).not.toContainEqual(
    expect.objectContaining({ id: library!.id }),
  );
  expect(await json(await refresh(refreshRequest()), 200)).toMatchObject({
    year: 2027,
    refreshedLocationIds: [data.locationId],
    preservedOverrideCount: 1,
    suppressedActiveCount: 1,
  });
  const suffix = `/holidays/suppressions/${suppression.id}`;
  const restored = await json(
    await restore(request('DELETE', suffix), context(suppression.id)),
    200,
  );
  expect(restored).toMatchObject({
    restored: true,
    id: suppression.id,
    locationId: data.locationId,
    libraryRowAvailable: true,
    effective: true,
    effectiveReason: null,
  });
  await error(
    await restore(request('DELETE', suffix), context(suppression.id)),
    404,
  );
});

it('rejects invalid data without touching the database and returns the 503 envelope', async () => {
  const data = await fixture();
  vi.mocked(getDbContext).mockClear();
  const malformed = new Request(pathFor('/absences'), {
    method: 'POST',
    body: '{',
  });
  for (const response of [
    GET(request('GET', '?teamId=invalid')),
    GET(request('GET', query(data.params) + `&teamId=${data.teamId}`)),
    GET(request('GET', query({ ...data.params, actor: 'injected' }))),
    createAbsence(malformed),
    createAbsence(
      request('POST', '/absences', { ...data.leave, date: undefined }),
    ),
    createAbsence(
      request('POST', '/absences', { ...data.leave, date: '2027-01-09' }),
    ),
    createAbsence(
      request('POST', '/absences', { ...data.leave, createdBy: 'injected' }),
    ),
    createAbsence(request('POST', '/absences?unexpected=true', data.leave)),
    createAbsence(
      request('POST', '/absences', {
        ...data.leave,
        fromDate: day,
        toDate: day,
      }),
    ),
    createAbsence(
      request('POST', '/absences', {
        ...data.leave,
        date: undefined,
        fromDate: '2027-01-05',
        toDate: day,
      }),
    ),
    updateAbsence(
      request('PATCH', '/absences/bad', { status: 'cancelled' }),
      context('bad'),
    ),
    overtime.PUT(
      request('PUT', '/overtime', {
        memberId: data.memberId,
        date: day,
        durationMinutes: 10,
      }),
    ),
    overtime.DELETE(
      request(
        'DELETE',
        '/overtime' +
          query({ memberId: data.memberId, date: day, kind: 'unknown' }),
      ),
    ),
    createCeremony(
      request('POST', '/ceremonies', { ...data.daily, actor: 'injected' }),
    ),
    createMeeting(
      request('POST', '/meetings', {
        ...data.teamMeeting,
        attendeeMemberIds: [],
      }),
    ),
    annual.GET(request('GET', '/holidays?year=2027&year=2027')),
  ])
    await error(await response, 400);
  expect(getDbContext).not.toHaveBeenCalled();

  vi.mocked(getCachedDbError).mockReturnValue(
    new FoundationError('init', 'Unavailable', 'Restore a backup.'),
  );
  await error(await GET(request('GET', query(data.params))), 503);
  const id = crypto.randomUUID();
  for (const response of [
    createAbsence(request('POST', '/absences', data.leave)),
    updateAbsence(
      request('PATCH', `/absences/${id}`, { note: null }),
      context(id),
    ),
    deleteAbsence(request('DELETE', `/absences/${id}`), context(id)),
    overtime.PUT(
      request('PUT', '/overtime', {
        memberId: data.memberId,
        date: day,
        durationMinutes: 60,
      }),
    ),
    overtime.DELETE(
      request(
        'DELETE',
        '/overtime' + query({ memberId: data.memberId, date: day }),
      ),
    ),
    overtimeById.PATCH(
      request('PATCH', `/overtime/${id}`, { note: null }),
      context(id),
    ),
    overtimeById.DELETE(request('DELETE', `/overtime/${id}`), context(id)),
  ]) {
    expect(await json(await response, 503)).toEqual({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'The organization database is unavailable.',
        details: [{ stage: 'init', recoveryHint: 'Restore a backup.' }],
      },
    });
  }
  expect(getDbContext).not.toHaveBeenCalled();
});

it('maps missing records, cross-ART queries and archived writes to HTTP errors', async () => {
  const data = await fixture();
  const other = await fixture();
  await error(
    await GET(
      request(
        'GET',
        query({ ...data.params, iterationId: crypto.randomUUID() }),
      ),
    ),
    404,
  );
  await error(
    await GET(request('GET', query({ ...data.params, teamId: other.teamId }))),
    409,
  );

  const postDaily = () =>
    createCeremony(request('POST', '/ceremonies', data.daily));
  await db
    .update(trains)
    .set({ recordStatus: 'archived' })
    .where(eq(trains.id, data.trainId));
  await error(await postDaily(), 409);
  await db
    .update(trains)
    .set({ recordStatus: 'active' })
    .where(eq(trains.id, data.trainId));
  await db
    .update(teams)
    .set({ recordStatus: 'archived' })
    .where(eq(teams.id, data.teamId));
  await error(await postDaily(), 409);
  await db
    .update(teams)
    .set({ recordStatus: 'active' })
    .where(eq(teams.id, data.teamId));
  await db
    .update(pis)
    .set({ recordStatus: 'archived' })
    .where(eq(pis.id, data.piId));
  await error(await postDaily(), 409);
  await db
    .update(members)
    .set({ recordStatus: 'archived' })
    .where(eq(members.id, data.memberId));
  await error(
    await createAbsence(request('POST', '/absences', data.leave)),
    409,
  );
  await db
    .update(locations)
    .set({ recordStatus: 'archived' })
    .where(eq(locations.id, data.locationId));
  await error(
    await annual.POST(request('POST', '/holidays', data.company)),
    409,
  );
});
