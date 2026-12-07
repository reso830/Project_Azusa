import { expect, it } from 'vitest';
import {
  buildDynamicCalendarKey,
  buildSprintCalendarDays,
} from '@/domain/calendar/grid';
import { makeLibrarySourceKey } from '@/domain/calendar/holiday-overrides';
import { resolveEffectiveLocationHolidays } from '@/domain/organization/holidays';
import * as schemas from '@/domain/calendar/schemas';
import { CreateAbsenceSchema } from '@/domain/organization/schemas';

it('suppresses a moved library holiday by stable location identity', () => {
  const original = {
    locationId: 'a',
    date: '2027-01-01',
    name: ' New Year ',
    source: 'library',
  } as const;
  const override = {
    ...original,
    source: 'manual',
    date: '2027-02-01',
    overridesLibraryKey: makeLibrarySourceKey(original.date, original.name),
  } as const;
  expect(resolveEffectiveLocationHolidays([original, override])).toEqual([
    override,
  ]);
});

it('keeps a three-week shifted window at normal width across four ISO weeks', () => {
  const grid = buildSprintCalendarDays(
    { scheduledStartDate: '2027-01-05', scheduledEndDate: '2027-01-25' },
    undefined,
    '2027-01-05',
  );
  expect(grid).toMatchObject({
    weeksCount: 3,
    compact: false,
    scheduledWeekdays: 15,
  });
  expect(grid.isoWeeks.map((week) => week.span)).toEqual([6, 7, 7, 1]);
});

it('rejects overtime durations outside quarter-hour steps', () => {
  const input = {
    memberId: '00000000-0000-4000-8000-000000000001',
    date: '2027-01-03',
  };
  expect(
    schemas.UpsertPlannedOvertimeSchema.safeParse({
      ...input,
      durationMinutes: 10,
    }).success,
  ).toBe(false);
  expect(
    schemas.UpsertPlannedOvertimeSchema.safeParse({
      ...input,
      durationMinutes: 90,
    }).success,
  ).toBe(true);
});

it('isolates overrides and suppressions by location and preserves same-date precedence', () => {
  const library = {
    locationId: 'ph',
    date: '2027-12-25',
    name: ' Christmas ',
    source: 'library',
  } as const;
  const other = { ...library, locationId: 'sg' };
  const company = {
    ...library,
    name: 'Company holiday',
    source: 'company',
  } as const;
  const key = makeLibrarySourceKey(library.date, library.name);
  expect(key).toBe('2027-12-25|christmas');
  expect(resolveEffectiveLocationHolidays([library, other, company])).toEqual([
    other,
    company,
  ]);
  const keys = new Map([['sg', new Set([key])]]);
  const rows = [library, other, company];
  const effective = resolveEffectiveLocationHolidays(rows, keys);
  expect(effective).toEqual([company]);
  expect(resolveEffectiveLocationHolidays(effective, keys)).toEqual(effective);
});

it.each([
  ['2027-01-04', '2027-01-15', 2, 14, false],
  ['2027-01-04', '2027-01-29', 4, 28, true],
  ['2027-01-29', '2027-02-18', 3, 21, false],
] as const)(
  'builds a complete Sprint from %s to %s',
  (start, end, weeksCount, count, compact) => {
    const grid = buildSprintCalendarDays(
      { scheduledStartDate: start, scheduledEndDate: end },
      undefined,
      '2027-02-01',
    );
    expect(grid).toMatchObject({ weeksCount, compact });
    expect(grid.days).toHaveLength(count);
    expect(grid.isoWeeks.reduce((days, week) => days + week.span, 0)).toBe(
      count,
    );
    if (start === '2027-01-29') {
      expect(grid.isoWeeks.map(({ span }) => span)).toEqual([3, 7, 7, 4]);
      expect(grid.days.find(({ date }) => date === '2027-02-01')).toMatchObject(
        { isMonthBoundary: true, isToday: true, isWeekend: false },
      );
    }
  },
);

it('extends Friday through Sunday and clips any extension at the next window', () => {
  const schedule = {
    scheduledStartDate: '2027-01-04',
    scheduledEndDate: '2027-01-15',
  };
  const normal = buildSprintCalendarDays(schedule, '2027-01-18', '2027-01-16');
  expect(normal.calendarEndDate).toBe('2027-01-17');
  expect(normal.days.at(-2)).toMatchObject({ isWeekend: true, isToday: true });
  const clipped = buildSprintCalendarDays(schedule, '2027-01-17', '2027-01-16');
  expect(clipped.calendarEndDate).toBe('2027-01-16');
  expect(clipped.scheduledWeekdays).toBe(10);
});

it('derives absence legend entries from the supplied catalog', () => {
  const custom = {
    id: 'custom',
    code: 'CUSTOM',
    name: 'Custom absence',
    color: '#112233',
    affectsCapacity: false,
  };
  const legend = buildDynamicCalendarKey([custom]);
  expect(legend.filter(({ kind }) => kind === 'absence')).toEqual([
    { ...custom, kind: 'absence' },
  ]);
  expect(legend.map(({ kind }) => kind)).toEqual(
    expect.arrayContaining([
      'overtime',
      'cancelled',
      'public_holiday',
      'company_holiday',
      'weekend',
      'today',
      'ceremony',
      'milestone',
    ]),
  );
});

it('validates each calendar command with strict fields and route-appropriate primitives', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const date = '2027-01-04';
  const durationMinutes = 15;
  const samples = [
    [
      schemas.CalendarViewQuerySchema,
      { teamId: id, piId: id, iterationId: id },
    ],
    [
      schemas.CreateCalendarAbsenceSchema,
      { memberId: id, absenceTypeId: id, date, portion: 'am', planned: false },
    ],
    [schemas.UpdateCalendarAbsenceSchema, { status: 'cancelled', note: null }],
    [
      schemas.UpsertPlannedOvertimeSchema,
      { memberId: id, date, durationMinutes },
    ],
    [schemas.DeletePlannedOvertimeQuerySchema, { memberId: id, date }],
    [
      schemas.CreateCeremonySchema,
      {
        teamId: id,
        iterationId: id,
        name: 'Daily',
        date: null,
        isRecurringDaily: true,
        durationMinutes,
      },
    ],
    [schemas.UpdateCeremonySchema, { date, durationMinutes }],
    [
      schemas.CreateMeetingSchema,
      {
        teamId: id,
        name: 'Meeting',
        date,
        durationMinutes,
        wholeTeam: false,
        attendeeMemberIds: [id],
      },
    ],
    [schemas.UpdateMeetingSchema, { wholeTeam: true, attendeeMemberIds: [] }],
    [schemas.CreateMilestoneSchema, { teamId: id, name: 'Release', date }],
    [schemas.UpdateMilestoneSchema, { date }],
    [schemas.AnnualHolidaysQuerySchema, { year: '2027' }],
    [
      schemas.CreateOperationalHolidaySchema,
      {
        locationId: id,
        name: 'Holiday',
        date,
        portion: 'full',
        confirmed: false,
        source: 'company',
      },
    ],
    [schemas.UpdateOperationalHolidaySchema, { confirmed: true }],
    [schemas.DeleteHolidayQuerySchema, { suppressLibrary: 'false' }],
    [schemas.RefreshHolidaysSchema, { year: 2027, locationId: id }],
  ] as const;
  for (const [schema, sample] of samples) {
    expect(schema.safeParse(sample).success).toBe(true);
    expect(schema.safeParse({ ...sample, actorId: id }).success).toBe(false);
  }
  const absence = {
    memberId: id,
    absenceTypeId: id,
    portion: 'am',
    planned: false,
  };
  expect(schemas.CreateCalendarAbsenceSchema.safeParse(absence).success).toBe(
    false,
  );
  expect(
    schemas.CreateCalendarAbsenceSchema.safeParse({
      ...absence,
      date: '2027-01-03',
    }).success,
  ).toBe(false);
  for (const change of [
    { date },
    { absenceTypeId: id },
    { portion: 'am' },
    { planned: false },
  ]) {
    expect(
      schemas.UpdateCalendarAbsenceSchema.safeParse({
        ...change,
        status: 'cancelled',
      }).success,
    ).toBe(false);
  }
  expect(schemas.UpdateCalendarAbsenceSchema.safeParse({}).success).toBe(false);
  expect(
    CreateAbsenceSchema.safeParse({ ...absence, date, extraHours: null })
      .success,
  ).toBe(true);
  expect(
    CreateAbsenceSchema.safeParse({ ...absence, date, extraHours: 0 }).error
      ?.issues[0]?.message,
  ).toContain('/api/calendar/overtime');
  const event = { teamId: id, name: 'Event', date, durationMinutes };
  expect(
    schemas.CreateCeremonySchema.safeParse({
      ...event,
      iterationId: id,
      isRecurringDaily: true,
    }).success,
  ).toBe(false);
  expect(
    schemas.CreateCeremonySchema.safeParse({
      ...event,
      iterationId: id,
      isRecurringDaily: false,
      date: null,
    }).success,
  ).toBe(false);
  expect(
    schemas.CreateMeetingSchema.safeParse({
      ...event,
      wholeTeam: true,
      date: '2027-01-03',
    }).success,
  ).toBe(false);
  for (const attendeeMemberIds of [[], [id, id]]) {
    expect(
      schemas.CreateMeetingSchema.safeParse({
        ...event,
        wholeTeam: false,
        attendeeMemberIds,
      }).success,
    ).toBe(false);
  }
  expect(
    schemas.DeleteHolidayQuerySchema.parse({ suppressLibrary: 'false' })
      .suppressLibrary,
  ).toBe(false);
  expect(
    schemas.AnnualHolidaysQuerySchema.safeParse({ year: '2101' }).success,
  ).toBe(false);
  expect(schemas.RefreshHolidaysSchema.safeParse({ year: 1999 }).success).toBe(
    false,
  );
});

it('expands eligible assigned days and validates future range and overtime contracts', async () => {
  const { expandMultiDayAbsenceRange } =
    await import('@/domain/calendar/absence-range');
  expect(
    expandMultiDayAbsenceRange({
      fromDate: '2027-02-05',
      toDate: '2027-02-11',
      assignments: [{ startDate: '2027-02-05', endDate: '2027-02-10' }],
      effectiveHolidays: [
        { date: '2027-02-08', portion: 'full' },
        { date: '2027-02-09', portion: 'half' },
      ],
    }),
  ).toEqual(['2027-02-05', '2027-02-09', '2027-02-10']);
  expect(
    expandMultiDayAbsenceRange({
      fromDate: '2027-02-06',
      toDate: '2027-02-07',
      assignments: [{ startDate: '2027-02-05', endDate: null }],
      effectiveHolidays: [],
    }),
  ).toEqual([]);
  const memberId = '11111111-1111-4111-8111-111111111111';
  const range = {
    memberId,
    absenceTypeId: memberId,
    fromDate: '2027-02-05',
    toDate: '2027-02-09',
    portion: 'am',
    planned: true,
  };
  expect(
    schemas.CreateCalendarAbsenceInputSchema.safeParse(range).success,
  ).toBe(true);
  expect(schemas.CreateCalendarAbsenceSchema.safeParse(range).success).toBe(
    false,
  );
  expect(
    schemas.CreateCalendarAbsenceInputSchema.safeParse({
      ...range,
      toDate: '2027-02-04',
    }).success,
  ).toBe(false);
  for (const durationMinutes of [60, 75, 120]) {
    expect(
      schemas.UpsertOvertimeSchema.safeParse({
        memberId,
        date: range.fromDate,
        kind: 'actual',
        durationMinutes,
      }).success,
    ).toBe(true);
  }
  expect(
    schemas.UpsertOvertimeSchema.safeParse({
      memberId,
      date: range.fromDate,
      durationMinutes: 45,
    }).success,
  ).toBe(false);
  expect(
    schemas.UpdateOvertimeByIdSchema.safeParse({ note: 'Edited' }).success,
  ).toBe(true);
  expect(
    schemas.UpdateOvertimeByIdSchema.safeParse({
      note: 'Edited',
      kind: 'actual',
    }).success,
  ).toBe(false);
  expect(
    schemas.UpdateOvertimeByIdSchema.safeParse({ note: 'Edited', memberId })
      .success,
  ).toBe(false);
});
