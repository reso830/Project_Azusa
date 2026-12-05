import { z } from 'zod';
import { isWeekday } from '../organization/cadence';

const uuid = z.uuidv4();
const date = z.iso.date();
const weekday = date.refine(isWeekday, 'Date must fall Monday through Friday');
const name = z.string().trim().min(1);
const note = z.string().nullable().optional();
const durationMinutes = z.number().int().min(15).max(1440).multipleOf(15);
const year = z.number().int().min(2000).max(2100);
const teamId = uuid;
const memberId = uuid;
const nonempty = (value: object) => Object.keys(value).length > 0;

export const CalendarViewQuerySchema = z.strictObject({
  teamId,
  piId: uuid,
  iterationId: uuid,
});
const absenceFields = {
  date: weekday,
  absenceTypeId: uuid,
  portion: z.enum(['full', 'am', 'pm']),
  planned: z.boolean(),
  note,
};
export const CreateCalendarAbsenceSchema = z.strictObject({
  memberId,
  ...absenceFields,
});
const CreateCalendarAbsenceRangeSchema = CreateCalendarAbsenceSchema.omit({
  date: true,
})
  .extend({ fromDate: date, toDate: date })
  .refine(({ fromDate, toDate }) => fromDate <= toDate, {
    path: ['toDate'],
    message: 'End date must be on or after start date',
  });

export const CreateCalendarAbsenceInputSchema = z.union([
  CreateCalendarAbsenceSchema,
  CreateCalendarAbsenceRangeSchema,
]);

const overtimeKind = z.enum(['planned', 'actual']);
const overtimeMinutes = z.number().int().min(60).max(1440).multipleOf(15);

export const UpsertOvertimeSchema = z.strictObject({
  memberId,
  date,
  kind: overtimeKind.optional(),
  durationMinutes: overtimeMinutes,
  note,
});

export const UpdateOvertimeByIdSchema = z
  .strictObject({
    date: date.optional(),
    durationMinutes: overtimeMinutes.optional(),
    note,
  })
  .refine(nonempty, 'Provide at least one change');

export const DeleteOvertimeQuerySchema = z.strictObject({
  memberId,
  date,
  kind: overtimeKind.optional(),
});

export const UpdateCalendarAbsenceSchema = z
  .strictObject({ ...absenceFields, status: z.enum(['active', 'cancelled']) })
  .partial()
  .refine(nonempty, 'Provide at least one change')
  .refine(
    ({ status, date, absenceTypeId, portion, planned }) =>
      status !== 'cancelled' ||
      [date, absenceTypeId, portion, planned].every(
        (value) => value === undefined,
      ),
    'Cancel an absence separately from changing its date, type, portion, or planned flag.',
  );

export const UpsertPlannedOvertimeSchema = z.strictObject({
  memberId,
  date,
  durationMinutes,
  note,
});
export const DeletePlannedOvertimeQuerySchema = z.strictObject({
  memberId,
  date,
});

const ceremony = { teamId, iterationId: uuid, name, durationMinutes };
export const CreateCeremonySchema = z.discriminatedUnion('isRecurringDaily', [
  z.strictObject({
    ...ceremony,
    isRecurringDaily: z.literal(true),
    date: z.null(),
  }),
  z.strictObject({
    ...ceremony,
    isRecurringDaily: z.literal(false),
    date: weekday,
  }),
]);
export const UpdateCeremonySchema = z
  .strictObject({ date: weekday, name, durationMinutes })
  .partial()
  .refine(nonempty, 'Provide at least one change');

const attendeeMemberIds = z
  .array(uuid)
  .refine((ids) => new Set(ids).size === ids.length, 'Attendees must be unique')
  .optional();
const meeting = {
  date: weekday,
  name,
  durationMinutes,
  wholeTeam: z.boolean(),
  attendeeMemberIds,
};
function validAttendees(wholeTeam: boolean, count: number) {
  return wholeTeam ? count === 0 : count > 0;
}
export const CreateMeetingSchema = z
  .strictObject({ ...meeting, teamId })
  .refine(
    ({ wholeTeam, attendeeMemberIds }) =>
      validAttendees(wholeTeam, attendeeMemberIds?.length ?? 0),
    'Use whole-Team attendance or select at least one Member',
  );
export const UpdateMeetingSchema = z
  .strictObject(meeting)
  .partial()
  .refine(nonempty, 'Provide at least one change')
  .refine(
    ({ wholeTeam, attendeeMemberIds }) =>
      wholeTeam === undefined ||
      attendeeMemberIds === undefined ||
      validAttendees(wholeTeam, attendeeMemberIds.length),
    'Use whole-Team attendance or select at least one Member',
  );

export const CreateMilestoneSchema = z.strictObject({ teamId, date, name });
export const UpdateMilestoneSchema = z
  .strictObject({ date, name })
  .partial()
  .refine(nonempty, 'Provide at least one change');

export const AnnualHolidaysQuerySchema = z.strictObject({
  year: z
    .string()
    .regex(/^\d{4}$/)
    .transform(Number)
    .pipe(year),
  trainId: uuid.optional(),
});
const holiday = {
  date,
  name,
  portion: z.enum(['full', 'half']),
  confirmed: z.boolean(),
};
export const CreateOperationalHolidaySchema = z.strictObject({
  ...holiday,
  locationId: uuid,
  source: z.enum(['company', 'manual']),
});
export const UpdateOperationalHolidaySchema = z
  .strictObject(holiday)
  .partial()
  .refine(nonempty, 'Provide at least one change');
export const DeleteHolidayQuerySchema = z.strictObject({
  suppressLibrary: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
export const RefreshHolidaysSchema = z.strictObject({
  year,
  locationId: uuid.optional(),
});
