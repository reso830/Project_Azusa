import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  createCalendarAbsence,
  deleteCalendarAbsence,
  updateCalendarAbsence,
  upsertPlannedOvertime,
  upsertOvertime,
  updateOvertimeById,
  deleteOvertimeById,
  deletePlannedOvertime,
  createCeremony,
  updateCeremony,
  deleteCeremony,
  createMeeting,
  updateMeeting,
  deleteMeeting,
  createMilestone,
  updateMilestone,
  deleteMilestone,
  getTeamSprintCalendar,
} from '@/application/calendar/calendar-service';
import {
  createOperationalHoliday,
  updateOperationalHoliday,
  deleteOperationalHoliday,
  restoreSuppressedHoliday,
  refreshLibraryHolidays,
  getAnnualHolidays,
} from '@/application/calendar/holiday-management-service';
import { getTeamPiCapacity } from '@/application/capacity/capacity-service';
import {
  deleteTeam,
  deleteMember,
  updateTeam,
} from '@/application/organization/organization-service';
import {
  createIteration,
  deleteIteration,
  listIterations,
  listPis,
  updateIteration,
} from '@/application/organization/cadence-service';
import {
  deleteLocation,
  listLocationHolidays,
  listLocations,
  updateLocation,
} from '@/application/organization/calendar-reference-service';
import { runMigrations } from '@/persistence/migrate';
import {
  absences,
  absenceTypes,
  categories,
  holidays,
  holidaySuppressions,
  iterations,
  locations,
  members,
  memberTeamAssignments,
  overheadDeductions,
  plannedOvertime,
  pis,
  teams,
  trains,
} from '@/persistence/schema';

const today = { today: '2027-01-04' };
const start = '2027-01-04';
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const trainId = id(1),
  teamId = id(2),
  piId = id(3),
  iterationId = id(4);
const second = id(5),
  memberId = id(6),
  teammate = id(7),
  weekendMember = id(8);
const context = { teamId, piId, iterationId };
const later = { ...context, iterationId: second };
let root: string;
let db: PgliteDatabase;
let client: PGlite;
let locationId: string;
let types: Map<string, string>;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'azusa-calendar-service-'));
  const dbDir = path.join(root, 'db');
  client = new PGlite(dbDir);
  db = drizzle(client);
  await runMigrations({ db, dbDir, ...today });
  locationId = (
    await db.select().from(locations).where(eq(locations.code, 'PH'))
  )[0]!.id;
  types = new Map(
    (await db.select().from(absenceTypes)).map((type) => [type.code, type.id]),
  );
  await db.delete(holidays);
  await db.insert(trains).values({ id: trainId, name: 'Calendar ART' });
  await db.insert(teams).values({ id: teamId, trainId, name: 'Calendar Team' });
  await db.insert(pis).values({
    id: piId,
    trainId,
    name: 'Q1',
    startDate: start,
    endDate: '2027-02-05',
  });
  await db.insert(iterations).values([
    {
      id: iterationId,
      piId,
      name: 'One',
      startDate: start,
      endDate: '2027-01-15',
    },
    {
      id: second,
      piId,
      name: 'Two',
      startDate: '2027-01-25',
      endDate: '2027-02-05',
    },
  ]);
  await db.insert(members).values([
    {
      id: memberId,
      locationId,
      fullName: 'Half time',
      initials: 'HT',
      role: 'Team member',
      fteFactor: 0.5,
    },
    {
      id: teammate,
      locationId,
      fullName: 'Teammate',
      initials: 'TM',
      role: 'Team member',
      fteFactor: 1,
    },
    {
      id: weekendMember,
      locationId,
      fullName: 'Weekend only',
      initials: 'WO',
      role: 'Team member',
    },
  ]);
  await db.insert(memberTeamAssignments).values([
    { memberId, teamId, startDate: start },
    { memberId: teammate, teamId, startDate: start },
    { memberId: weekendMember, teamId, startDate: '2027-02-07' },
  ]);
}, 90000);

afterEach(async () => {
  try {
    await client?.close();
  } finally {
    if (root) await rm(root, { recursive: true, force: true });
  }
}, 30000);

function leave(date: string, code = 'AL') {
  return {
    memberId,
    absenceTypeId: types.get(code)!,
    date,
    portion: 'full',
    planned: true,
  };
}

function holiday(
  date: string,
  name: string,
  source: 'company' | 'manual' = 'company',
  portion: 'full' | 'half' = 'full',
) {
  return { locationId, date, name, source, portion, confirmed: false };
}

it('archives a Sprint without losing its calendar, preserving the reserved dates and keeping historical reads read-only', async () => {
  const ceremonyInput = {
    teamId,
    iterationId,
    name: 'Archive test planning',
    date: start,
    durationMinutes: 60,
    isRecurringDaily: false,
  };
  const { ceremony } = await createCeremony(db, ceremonyInput, today);
  const original = await getTeamSprintCalendar(db, context, today);
  expect(original.readOnly).toBe(false);
  await updateIteration(db, iterationId, { recordStatus: 'archived' });
  expect((await listIterations(db, piId)).map(({ id }) => id)).toEqual([
    second,
  ]);
  expect(await listPis(db, { trainId, includeArchived: true })).toEqual([
    expect.objectContaining({
      iterations: expect.arrayContaining([
        expect.objectContaining({
          id: iterationId,
          recordStatus: 'archived',
          hasPlannedWork: true,
        }),
      ]),
    }),
  ]);
  await expect(
    createIteration(db, piId, {
      name: 'Conflicting Sprint',
      kind: 'development',
      startDate: start,
      endDate: '2027-01-08',
    }),
  ).rejects.toMatchObject({
    status: 409,
    message: expect.stringMatching(/overlap/i),
  });

  const historical = await getTeamSprintCalendar(db, context, today);
  expect(historical).toEqual({
    ...original,
    archivedSprint: true,
    readOnly: true,
  });
  expect(
    (await getTeamPiCapacity(db, { teamId, piId }, today)).iterations.map(
      ({ iterationId }) => iterationId,
    ),
  ).toEqual([second]);
  await expect(
    createCeremony(db, { ...ceremonyInput, name: 'Another planning' }, today),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    updateCeremony(db, ceremony.id, { durationMinutes: 90 }, today),
  ).rejects.toMatchObject({ status: 409 });
  await expect(deleteCeremony(db, ceremony.id)).rejects.toMatchObject({
    status: 409,
  });
  await expect(deleteIteration(db, iterationId)).rejects.toMatchObject({
    status: 409,
  });
  await updateIteration(db, iterationId, { recordStatus: 'active' });
  expect(await getTeamSprintCalendar(db, context, today)).toEqual(original);
});

async function views() {
  const [first, last, pi] = await Promise.all([
    getTeamSprintCalendar(db, context, today),
    getTeamSprintCalendar(db, later, today),
    getTeamPiCapacity(db, { teamId, piId }, today),
  ]);
  for (const calendar of [first, last]) {
    const sprint = pi.iterations.find(
      ({ iterationId }) => iterationId === calendar.iteration.iterationId,
    )!;
    expect(calendar.teamSprintDevHours).toBe(sprint.teamDevHours);
    for (const member of calendar.members) {
      const cell = pi.members
        .find((row) => row.memberId === member.memberId)
        ?.cells.find(({ iterationId }) => iterationId === sprint.iterationId);
      if (cell && member.sprintDevHours !== null)
        expect(member.sprintDevHours).toBe(cell.devHours);
    }
  }
  return { first, last, pi };
}

it('creates ranges atomically and keeps planned and actual overtime separate', async () => {
  await db
    .insert(holidays)
    .values([
      holiday('2027-01-11', 'Full holiday'),
      holiday('2027-01-12', 'Half holiday', 'company', 'half'),
    ]);
  const { date, ...base } = leave('2027-01-08');
  const range = {
    ...base,
    fromDate: date,
    toDate: '2027-01-12',
    note: 'Visible in both views',
  };
  const am = await createCalendarAbsence(
    db,
    { ...range, portion: 'am' },
    today,
  );
  expect(am.absences.map(({ date, portion }) => [date, portion])).toEqual([
    ['2027-01-08', 'am'],
    ['2027-01-12', 'am'],
  ]);
  await expect(
    createCalendarAbsence(db, { ...range, fromDate: '2027-01-07' }, today),
  ).rejects.toMatchObject({
    status: 409,
    details: [{ date: '2027-01-08' }, { date: '2027-01-12' }],
  });
  expect(await db.$count(absences)).toBe(2);
  await expect(
    createCalendarAbsence(
      db,
      { ...range, fromDate: '2027-01-09', toDate: '2027-01-11' },
      today,
    ),
  ).rejects.toMatchObject({ status: 400 });
  for (const row of am.absences)
    await expect(deleteCalendarAbsence(db, row.id)).resolves.toEqual({
      deleted: true,
      id: row.id,
    });

  const planned = await upsertOvertime(
    db,
    { memberId, date, durationMinutes: 60 },
    today,
  );
  const later = { today: '2027-01-13' };
  const actualInput = {
    memberId,
    date: '2027-01-12',
    kind: 'actual',
    durationMinutes: 60,
  };
  await expect(upsertOvertime(db, actualInput, today)).rejects.toMatchObject({
    status: 400,
  });
  await expect(
    upsertOvertime(db, { ...actualInput, kind: 'planned' }, later),
  ).rejects.toMatchObject({ status: 400 });
  const actual = await upsertOvertime(db, actualInput, later);
  expect(actual.warnings).toEqual([]);
  const full = await createCalendarAbsence(db, range, later);
  expect(full.absence).toEqual(full.absences[0]);
  expect(full.warnings).toEqual(['overlaps_planned_overtime']);
  expect(full.warningDetails).toEqual([
    { code: 'overlaps_planned_overtime', date },
  ]);

  const [legacy] = await db
    .insert(plannedOvertime)
    .values({
      memberId,
      date: actualInput.date,
      kind: 'planned',
      durationMinutes: 30,
    })
    .returning();
  await expect(
    updateOvertimeById(db, legacy!.id, { note: 'Legacy note' }, later),
  ).resolves.toMatchObject({
    overtime: {
      id: legacy!.id,
      memberId,
      kind: 'planned',
      durationMinutes: 30,
      note: 'Legacy note',
    },
  });
  await expect(
    updateOvertimeById(db, legacy!.id, { date: '2027-01-07' }, later),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    updateOvertimeById(db, legacy!.id, { date }, today),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    updateOvertimeById(db, actual.overtime.id, { date: later.today }, later),
  ).rejects.toMatchObject({ status: 400 });

  const view = await getTeamSprintCalendar(db, context, later);
  const cell = view.members
    .find((row) => row.memberId === memberId)!
    .dailyCells.find(({ date }) => date === actualInput.date);
  expect(cell).toMatchObject({
    absences: [{ note: range.note }],
    overtime: { id: legacy!.id, kind: 'planned' },
    actualOvertime: { id: actual.overtime.id, kind: 'actual' },
  });
  await deleteOvertimeById(db, legacy!.id);
  await deletePlannedOvertime(db, { memberId, date: actualInput.date });
  expect(await db.select().from(plannedOvertime)).toEqual(
    expect.arrayContaining([planned.overtime, actual.overtime]),
  );
  expect(await db.$count(plannedOvertime)).toBe(2);
});

it('validates context, dated leave, cancellation, attendance and half days', async () => {
  await expect(async () => getTeamSprintCalendar(db, {})).rejects.toMatchObject(
    { status: 400 },
  );
  await expect(
    getTeamSprintCalendar(db, { ...context, piId: id(99) }),
  ).rejects.toMatchObject({ status: 404 });
  for (const date of [undefined, '2027-01-03']) {
    await expect(async () =>
      createCalendarAbsence(db, { ...leave(start), date }),
    ).rejects.toMatchObject({ status: 400 });
  }
  await expect(
    createCalendarAbsence(db, leave('2026-12-31')),
  ).rejects.toMatchObject({ status: 409 });
  const { absence } = await createCalendarAbsence(db, leave(start), {
    today: '2027-03-01',
  });
  await expect(
    updateCalendarAbsence(db, absence.id, { date: '2026-12-31' }),
  ).rejects.toMatchObject({ status: 409 });
  const { absence: moved } = await updateCalendarAbsence(db, absence.id, {
    date: '2027-01-05',
  });
  expect(moved.date).toBe('2027-01-05');
  await expect(
    createCalendarAbsence(db, { ...leave(moved.date), portion: 'am' }),
  ).rejects.toMatchObject({ status: 409 });
  for (const edit of [
    { date: start },
    { absenceTypeId: types.get('AL') },
    { portion: 'pm' },
    { planned: false },
  ]) {
    await expect(async () =>
      updateCalendarAbsence(db, absence.id, { status: 'cancelled', ...edit }),
    ).rejects.toMatchObject({ status: 400 });
  }
  await db
    .update(memberTeamAssignments)
    .set({ startDate: '2027-01-06' })
    .where(eq(memberTeamAssignments.memberId, memberId));
  const { absence: cancelled } = await updateCalendarAbsence(db, absence.id, {
    status: 'cancelled',
  });
  expect(cancelled.status).toBe('cancelled');
  expect(
    (await updateCalendarAbsence(db, absence.id, { status: 'cancelled' }))
      .absence,
  ).toEqual(cancelled);
  const { absence: noted } = await updateCalendarAbsence(db, absence.id, {
    status: 'cancelled',
    note: 'Changed plans',
  });
  expect(noted).toMatchObject({
    status: 'cancelled',
    date: moved.date,
    note: 'Changed plans',
  });
  await expect(
    updateCalendarAbsence(db, absence.id, { date: '2027-01-07' }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    updateCalendarAbsence(db, absence.id, { status: 'active' }),
  ).rejects.toMatchObject({ status: 409 });
  await db
    .update(memberTeamAssignments)
    .set({ startDate: start })
    .where(eq(memberTeamAssignments.memberId, memberId));
  for (const code of ['BT', 'WFH', 'ON_SITE'])
    await createCalendarAbsence(db, leave('2027-01-06', code));
  await createCalendarAbsence(db, {
    ...leave('2027-01-07', 'HD'),
    portion: 'am',
  });
  const first = await getTeamSprintCalendar(db, context, today);
  const row = first.members.find((member) => member.memberId === memberId)!;
  expect(row.dailyCells.find(({ date }) => date === moved.date)).toMatchObject({
    devHours: 4,
    absences: [{ id: absence.id, status: 'cancelled', note: 'Changed plans' }],
  });
  expect(
    row.dailyCells.find(({ date }) => date === '2027-01-06'),
  ).toMatchObject({ devHours: 4 });
  expect(
    row.dailyCells.find(({ date }) => date === '2027-01-07'),
  ).toMatchObject({ devHours: 2 });
});

it('reconciles both views with all inputs and the final trailing-weekend assignment', async () => {
  const { absence } = await createCalendarAbsence(db, leave('2027-01-05'));
  const overtime = { memberId, date: absence.date, durationMinutes: 60 };
  const { overtime: firstEntry, warnings } = await upsertPlannedOvertime(
    db,
    overtime,
    today,
  );
  expect(warnings).toEqual(['overlaps_full_day_absence']);
  expect(
    (
      await upsertPlannedOvertime(
        db,
        { ...overtime, durationMinutes: 90 },
        today,
      )
    ).overtime.id,
  ).toBe(firstEntry.id);
  expect(
    (await db.select().from(absences).where(eq(absences.id, absence.id)))[0],
  ).toEqual(absence);
  expect(
    (
      await upsertPlannedOvertime(
        db,
        { ...overtime, date: '2027-01-18' },
        today,
      )
    ).warnings,
  ).toEqual(['outside_sprint_window']);
  await deletePlannedOvertime(db, { memberId, date: '2027-01-18' });
  await deletePlannedOvertime(db, { memberId, date: '2027-01-18' });
  expect(
    (
      await upsertPlannedOvertime(
        db,
        {
          memberId: weekendMember,
          date: '2027-02-07',
          durationMinutes: 120,
        },
        today,
      )
    ).warnings,
  ).toEqual([]);
  await createCeremony(db, {
    teamId,
    iterationId,
    date: null,
    name: 'Stand-up',
    durationMinutes: 15,
    isRecurringDaily: true,
  });
  await createCeremony(db, {
    teamId,
    iterationId,
    date: start,
    name: 'Planning',
    durationMinutes: 120,
    isRecurringDaily: false,
  });
  await createMeeting(db, {
    teamId,
    date: start,
    name: 'Attendees',
    durationMinutes: 60,
    wholeTeam: false,
    attendeeMemberIds: [memberId],
  });
  await createMeeting(db, {
    teamId,
    date: '2027-01-06',
    name: 'All',
    durationMinutes: 30,
    wholeTeam: true,
  });
  await createOperationalHoliday(db, holiday('2027-01-08', 'Full'));
  await createOperationalHoliday(
    db,
    holiday('2027-01-08', 'Half', 'manual', 'half'),
  );
  await db
    .update(members)
    .set({ fteFactor: 0.5 })
    .where(eq(members.id, teammate));
  await db.insert(categories).values({
    id: id(11),
    trainId,
    name: 'Overhead',
    shortLabel: 'OH',
    color: '#224466',
    kind: 'overhead',
  });
  await db.insert(overheadDeductions).values({
    teamId,
    memberId,
    iterationId,
    categoryId: id(11),
    deductedHours: 2,
    source: 'pi_plan',
  });
  const { first, last, pi } = await views();
  const dayOne = (memberId: string) =>
    first.members.find((row) => row.memberId === memberId)?.dailyCells[0];
  expect(dayOne(memberId)).toMatchObject({
    devHours: 4,
    meetingMinutes: 60,
  });
  expect(dayOne(teammate)).toMatchObject({ devHours: 4, meetingMinutes: 0 });
  expect(first.holidays.map(({ devDaysLost }) => devDaysLost)).toEqual([1, 0]);
  expect(
    first.holidays.reduce((total, { devDaysLost }) => total + devDaysLost, 0),
  ).toBe(
    pi.members.reduce(
      (total, member) =>
        total + member.fteFactor * member.cells[0]!.holidayDaysRaw,
      0,
    ),
  );
  expect(last.iteration.calendarEndDate).toBe('2027-02-07');
  expect(
    last.members
      .find((row) => row.memberId === weekendMember)
      ?.dailyCells.at(-1),
  ).toMatchObject({ assigned: true, devHours: 2 });
  expect(first.teamSprintOverheadHours).toBe(2);
});

it('guards calendar mutations and prevents orphaned ceremonies across schedule edits', async () => {
  const daily = {
    teamId,
    iterationId,
    date: null,
    name: 'Stand-up',
    durationMinutes: 15,
    isRecurringDaily: true,
  };
  const { ceremony: recurring } = await createCeremony(db, daily);
  await expect(createCeremony(db, daily)).rejects.toMatchObject({
    status: 409,
  });
  const { ceremony } = await createCeremony(db, {
    ...daily,
    isRecurringDaily: false,
    name: 'Planning',
    date: start,
  });
  await expect(
    updateTeam(db, teamId, { sprintOffsetWorkdays: 1 }, today),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    updateIteration(
      db,
      iterationId,
      { startDate: '2027-01-05' },
      { today: '2027-03-01' },
    ),
  ).rejects.toMatchObject({ status: 409 });
  await expect(deleteIteration(db, iterationId)).rejects.toMatchObject({
    status: 409,
    message: expect.stringMatching(/ceremonies/),
  });
  await expect(deleteTeam(db, teamId)).rejects.toMatchObject({
    status: 409,
    message: expect.stringMatching(/calendar/),
  });
  await updateTeam(
    db,
    teamId,
    { sprintOffsetWorkdays: 1 },
    { today: '2027-03-01' },
  );
  expect(
    (await updateCeremony(db, ceremony.id, { date: '2027-01-05' })).ceremony
      .date,
  ).toBe('2027-01-05');
  await deleteCeremony(db, recurring.id);
  const meeting = {
    teamId,
    date: '2027-01-05',
    name: 'Planning meeting',
    durationMinutes: 15,
    wholeTeam: false,
    attendeeMemberIds: [teammate],
  };
  await expect(async () =>
    createMeeting(db, { ...meeting, date: '2027-01-09' }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    createMeeting(db, { ...meeting, attendeeMemberIds: [weekendMember] }),
  ).rejects.toMatchObject({ status: 409 });
  const saved = (await createMeeting(db, meeting)).meeting;
  await expect(deleteMember(db, teammate)).rejects.toMatchObject({
    status: 409,
    message: expect.stringMatching(/attendance/),
  });
  expect(
    (await updateMeeting(db, saved.id, { wholeTeam: true })).meeting
      .attendeeMemberIds,
  ).toEqual([]);
  await deleteMeeting(db, saved.id);
  for (const name of ['Deploy', 'Review'])
    await createMilestone(db, { teamId, date: '2027-01-05', name });
  const view = await getTeamSprintCalendar(db, context, today);
  expect(
    view.days.find(({ date }) => date === '2027-01-05')?.milestones,
  ).toHaveLength(2);
  const milestone = view.milestones[0]!;
  await updateMilestone(db, milestone.id, { name: 'Updated' });
  await deleteMilestone(db, milestone.id);
});

it('resolves cross-Sprint overrides and preserves the suppression lifecycle across refresh', async () => {
  const [original] = await db
    .insert(holidays)
    .values({
      locationId,
      date: '2027-01-15',
      name: 'Estimated',
      confirmed: false,
    })
    .returning();
  const initial = await views();
  const { holiday: moved } = await updateOperationalHoliday(db, original!.id, {
    date: '2027-01-25',
    confirmed: true,
  });
  await expect(
    updateOperationalHoliday(db, original!.id, { date: '2027-01-26' }),
  ).rejects.toMatchObject({ status: 409 });
  const shifted = await views();
  expect(
    shifted.first.teamSprintDevHours - initial.first.teamSprintDevHours,
  ).toBe(12);
  expect(
    initial.last.teamSprintDevHours - shifted.last.teamSprintDevHours,
  ).toBe(12);
  expect((await deleteOperationalHoliday(db, moved.id)).revertedToLibrary).toBe(
    true,
  );
  expect((await views()).first.teamSprintDevHours).toBe(
    initial.first.teamSprintDevHours,
  );
  const newOverride = (
    await updateOperationalHoliday(db, original!.id, { date: '2027-01-25' })
  ).holiday;
  expect(
    (
      await deleteOperationalHoliday(db, newOverride.id, {
        suppressLibrary: true,
      })
    ).suppressedLibraryHoliday,
  ).toBe(true);
  const suppression = async () =>
    (
      await db
        .select()
        .from(holidaySuppressions)
        .where(eq(holidaySuppressions.locationId, locationId))
    )[0]!;
  expect(
    (await listLocationHolidays(db, locationId, { year: 2027 })).find(
      ({ id }) => id === original!.id,
    )?.effective,
  ).toBe(false);
  expect(
    (await listLocations(db, { year: 2027 })).find(
      ({ id }) => id === locationId,
    )?.holidayCount,
  ).toBe(0);
  expect(
    (await restoreSuppressedHoliday(db, (await suppression()).id)).effective,
  ).toBe(true);
  expect((await views()).first.teamSprintDevHours).toBe(
    initial.first.teamSprintDevHours,
  );
  await updateOperationalHoliday(db, original!.id, { date: '2027-01-25' });
  await deleteOperationalHoliday(db, original!.id);
  expect(
    await db.select().from(holidays).where(eq(holidays.id, original!.id)),
  ).toHaveLength(1);
  expect(
    (await getAnnualHolidays(db, { year: '2027' })).holidays.some(
      ({ name }) => name === 'Estimated',
    ),
  ).toBe(false);
  await updateLocation(
    db,
    locationId,
    { countryCode: 'SG' },
    { today: '2026-12-31' },
  );
  expect(
    await restoreSuppressedHoliday(db, (await suppression()).id),
  ).toMatchObject({
    libraryRowAvailable: false,
    effective: false,
    effectiveReason: 'library_row_missing',
    warning: 'library_holiday_no_longer_generated',
  });
  await refreshLibraryHolidays(db, { locationId, year: 2027 });
  const [publicHoliday] = await db
    .select()
    .from(holidays)
    .where(
      and(
        eq(holidays.locationId, locationId),
        eq(holidays.date, '2027-01-01'),
        eq(holidays.source, 'library'),
      ),
    );
  await deleteOperationalHoliday(db, publicHoliday!.id);
  const company = await createOperationalHoliday(
    db,
    holiday(start, 'Preserved company'),
  );
  const manual = await createOperationalHoliday(
    db,
    holiday('2027-01-05', 'Preserved manual', 'manual'),
  );
  const firstRefresh = await refreshLibraryHolidays(db, {
    locationId,
    year: 2027,
  });
  const secondRefresh = await refreshLibraryHolidays(db, {
    locationId,
    year: 2027,
  });
  expect(secondRefresh.suppressedActiveCount).toBe(1);
  expect(secondRefresh.insertedLibraryCount).toBe(
    firstRefresh.insertedLibraryCount,
  );
  const annual = await getAnnualHolidays(db, { year: '2027' });
  expect(annual.holidays.some(({ id }) => id === company.holiday.id)).toBe(
    true,
  );
  expect(annual.holidays.some(({ id }) => id === manual.holiday.id)).toBe(true);
  expect(annual.suppressions).toContainEqual(
    expect.objectContaining({ id: (await suppression()).id }),
  );
  expect(
    (await restoreSuppressedHoliday(db, (await suppression()).id)).effective,
  ).toBe(true);
  const [reseeded] = await db
    .select()
    .from(holidays)
    .where(
      and(
        eq(holidays.locationId, locationId),
        eq(holidays.date, '2027-01-01'),
        eq(holidays.source, 'library'),
      ),
    );
  await deleteOperationalHoliday(db, reseeded!.id);
  await createOperationalHoliday(
    db,
    holiday('2027-01-01', 'Company shadows public'),
  );
  expect(
    await restoreSuppressedHoliday(db, (await suppression()).id),
  ).toMatchObject({
    libraryRowAvailable: true,
    effective: false,
    effectiveReason: 'overridden_by_company_or_manual',
  });
  const [isolated] = await db
    .insert(locations)
    .values({
      code: 'TEST',
      name: 'Test location',
      countryCode: 'PH',
      timeZone: 'Asia/Manila',
      calendarSource: 'Public',
    })
    .returning();
  await db.insert(holidaySuppressions).values({
    locationId: isolated!.id,
    originalDate: start,
    librarySourceKey: `${start}|holiday`,
    originalName: 'Holiday',
  });
  await expect(deleteLocation(db, isolated!.id)).rejects.toMatchObject({
    status: 409,
    message: expect.stringMatching(/suppressions/),
  });
});

it('loads an override whose current date falls outside the original PI', async () => {
  const nextPi = id(12),
    nextSprint = id(13);
  const next = { teamId, piId: nextPi, iterationId: nextSprint };
  const originalDate = '2027-02-05';
  const nextDate = '2027-02-08';
  await db.insert(pis).values({
    id: nextPi,
    trainId,
    name: 'Next PI',
    startDate: nextDate,
    endDate: '2027-02-19',
  });
  await db.insert(iterations).values({
    id: nextSprint,
    piId: nextPi,
    name: 'Next Sprint',
    startDate: nextDate,
    endDate: '2027-02-19',
  });
  const [original] = await db
    .insert(holidays)
    .values({
      locationId,
      date: originalDate,
      name: 'Estimated PI crossover',
      confirmed: false,
    })
    .returning();
  const originalCalendar = await getTeamSprintCalendar(db, later, today);
  const nextCalendar = await getTeamSprintCalendar(db, next, today);
  await updateOperationalHoliday(db, original!.id, {
    date: nextDate,
    confirmed: true,
  });
  const [oldView, newView, oldCapacity, newCapacity] = await Promise.all([
    getTeamSprintCalendar(db, later, today),
    getTeamSprintCalendar(db, next, today),
    getTeamPiCapacity(db, { teamId, piId }, today),
    getTeamPiCapacity(db, { teamId, piId: nextPi }, today),
  ]);
  expect(oldView.holidays).toEqual([]);
  expect(newView.holidays).toContainEqual(
    expect.objectContaining({ date: nextDate, source: 'manual' }),
  );
  expect(oldView.teamSprintDevHours).toBe(
    originalCalendar.teamSprintDevHours + 12,
  );
  expect(newView.teamSprintDevHours).toBe(nextCalendar.teamSprintDevHours - 20);
  expect(
    oldCapacity.iterations.find((sprint) => sprint.iterationId === second)
      ?.teamDevHours,
  ).toBe(oldView.teamSprintDevHours);
  expect(newCapacity.iterations[0]?.teamDevHours).toBe(
    newView.teamSprintDevHours,
  );
});
