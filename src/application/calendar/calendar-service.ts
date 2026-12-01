import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '../../domain/audit/actor';
import { buildSprintCalendarDays } from '../../domain/calendar/grid';
import { getServerTodayIsoDate } from '../../domain/calendar/iso-week';
import * as schema from '../../domain/calendar/schemas';
import { calculateTeamSprintCalendarCapacity } from '../../domain/capacity/engine';
import {
  computeTeamIterationSchedule,
  isWeekday,
} from '../../domain/organization/cadence';
import { IdPathSchema } from '../../domain/organization/schemas';
import {
  absenceTypes,
  absences,
  iterations,
  meetings,
  meetingAttendees,
  members,
  memberTeamAssignments as assignments,
  milestones,
  pis,
  plannedOvertime,
  sprintCeremonies,
  teams,
  trains,
} from '../../persistence/schema';
import { readTeamPiCapacityInput } from '../capacity/capacity-service';
import {
  ConflictError,
  NotFoundError,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  writeOrganization,
  type OrganizationOptions,
  type OrganizationTransaction as Tx,
} from '../organization/errors';

function assignmentOn(date: string) {
  return and(
    lte(assignments.startDate, date),
    or(isNull(assignments.endDate), gte(assignments.endDate, date)),
  );
}

function audit(options: OrganizationOptions) {
  const actor = resolveActor(options.actor);
  return { createdBy: actor, updatedBy: actor };
}

async function requireMember(tx: Tx, id: string) {
  requireActive(
    requireRecord(
      await tx.select().from(members).where(eq(members.id, id)),
      'Member',
    ),
    'Member',
  );
}

async function writableTeam(tx: Tx, id: string) {
  const { team, train } = requireRecord(
    await tx
      .select({ team: teams, train: trains })
      .from(teams)
      .innerJoin(trains, eq(teams.trainId, trains.id))
      .where(eq(teams.id, id)),
    'Team',
  );
  requireActive(train, 'ART');
  requireActive(team, 'Team');
  return team;
}

export function getTeamSprintCalendar(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { teamId, piId, iterationId } = validate(
    schema.CalendarViewQuerySchema,
    input,
  );
  const today = options.today ?? getServerTodayIsoDate();
  return db.transaction(async (tx) => {
    const inputs = await readTeamPiCapacityInput(tx, { teamId, piId }, today);
    const iteration = requireRecord(
      await tx.select().from(iterations).where(eq(iterations.id, iterationId)),
      'Iteration',
    );
    if (iteration.piId !== piId)
      throw new ConflictError('The Iteration must belong to the selected PI.');
    const calendar = calculateTeamSprintCalendarCapacity(inputs, iterationId);
    const milestonesInWindow = await tx
      .select()
      .from(milestones)
      .where(
        and(
          eq(milestones.teamId, teamId),
          gte(milestones.date, calendar.iteration.calendarStartDate),
          lte(milestones.date, calendar.iteration.calendarEndDate),
        ),
      )
      .orderBy(asc(milestones.date), asc(milestones.name), asc(milestones.id));
    const ceremonyRows = inputs.ceremonies.filter(
      (row) => row.iterationId === iterationId,
    );
    const meetingRows = inputs.meetings.filter(
      ({ date }) =>
        date >= calendar.iteration.calendarStartDate &&
        date <= calendar.iteration.calendarEndDate,
    );
    const absenceById = new Map(inputs.absences.map((row) => [row.id, row]));
    const overtimeByMemberDate = new Map(
      inputs.plannedOvertime.map((row) => [`${row.memberId}|${row.date}`, row]),
    );
    return {
      ...calendar,
      ceremonies: ceremonyRows,
      meetings: meetingRows,
      members: calendar.members.map((member) => ({
        ...member,
        dailyCells: member.dailyCells.map((cell) => ({
          ...cell,
          absences: cell.absences.map(({ id }) => absenceById.get(id)!),
          overtime:
            cell.overtime === null
              ? null
              : overtimeByMemberDate.get(`${member.memberId}|${cell.date}`)!,
        })),
      })),
      absenceTypes: await tx
        .select()
        .from(absenceTypes)
        .orderBy(asc(absenceTypes.code), asc(absenceTypes.id)),
      milestones: milestonesInWindow,
      days: calendar.days.map((day) => ({
        ...day,
        ceremonies: ceremonyRows.filter((row) => row.date === day.date),
        milestones: milestonesInWindow.filter(({ date }) => date === day.date),
      })),
    };
  });
}

async function validateActiveAbsence(
  tx: Tx,
  data: Pick<
    typeof absences.$inferSelect,
    'memberId' | 'date' | 'absenceTypeId' | 'portion'
  >,
  ignoreId?: string,
) {
  const { memberId, date, absenceTypeId, portion } = data;
  // Revalidate stored fields too when a cancelled historical record is reactivated.
  validate(schema.CreateCalendarAbsenceSchema, {
    memberId,
    date,
    absenceTypeId,
    portion,
    planned: true,
  });
  const type = requireRecord(
    await tx
      .select()
      .from(absenceTypes)
      .where(eq(absenceTypes.id, absenceTypeId)),
    'Absence type',
  );
  if (
    !(await tx.$count(
      assignments,
      and(eq(assignments.memberId, memberId), assignmentOn(date)),
    ))
  )
    throw new ConflictError('The Member has no Team assignment on this date.');
  if (type.affectsCapacity) {
    const others = await tx
      .select({ id: absences.id, portion: absences.portion })
      .from(absences)
      .innerJoin(absenceTypes, eq(absences.absenceTypeId, absenceTypes.id))
      .where(
        and(
          eq(absences.memberId, memberId),
          eq(absences.date, date),
          eq(absences.status, 'active'),
          eq(absenceTypes.affectsCapacity, true),
        ),
      );
    if (
      others.some(
        (row) =>
          row.id !== ignoreId &&
          (portion === 'full' ||
            row.portion === 'full' ||
            row.portion === portion),
      )
    )
      throw new ConflictError(
        'The Member already has overlapping capacity-affecting leave on this date.',
      );
  }
  return portion === 'full' &&
    (await tx.$count(
      plannedOvertime,
      and(
        eq(plannedOvertime.memberId, memberId),
        eq(plannedOvertime.date, date),
      ),
    ))
    ? ['overlaps_planned_overtime' as const]
    : [];
}

export function createCalendarAbsence(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const data = validate(schema.CreateCalendarAbsenceSchema, input);
  return writeOrganization(db, async (tx) => {
    await requireMember(tx, data.memberId);
    const warnings = await validateActiveAbsence(tx, data);
    const absence = requireRecord(
      await tx
        .insert(absences)
        .values({ ...data, ...audit(options) })
        .returning(),
      'Absence',
    );
    return { absence, warnings };
  });
}

export function updateCalendarAbsence(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  validate(IdPathSchema, { id });
  const data = validate(schema.UpdateCalendarAbsenceSchema, input);
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx.select().from(absences).where(eq(absences.id, id)),
      'Absence',
    );
    await requireMember(tx, current.memberId);
    if (
      data.status === 'cancelled' &&
      current.status === 'cancelled' &&
      data.note === undefined
    )
      return { absence: current, warnings: [] };
    if (current.status === 'cancelled' && data.status === undefined)
      throw new ConflictError(
        'Cancelled absences cannot be edited; reactivate first or create a new absence.',
      );
    const warnings =
      data.status === 'cancelled'
        ? []
        : await validateActiveAbsence(tx, { ...current, ...data }, id);
    const absence = requireRecord(
      await tx
        .update(absences)
        .set({ ...data, updatedBy: resolveActor(options.actor) })
        .where(eq(absences.id, id))
        .returning(),
      'Absence',
    );
    return { absence, warnings };
  });
}

async function inAssignedSprintWindow(tx: Tx, memberId: string, date: string) {
  const rows = await tx
    .select({ team: teams, iteration: iterations })
    .from(assignments)
    .innerJoin(teams, eq(teams.id, assignments.teamId))
    .innerJoin(trains, eq(trains.id, teams.trainId))
    .innerJoin(pis, eq(pis.trainId, teams.trainId))
    .innerJoin(iterations, eq(iterations.piId, pis.id))
    .where(
      and(
        eq(assignments.memberId, memberId),
        assignmentOn(date),
        eq(teams.recordStatus, 'active'),
        eq(trains.recordStatus, 'active'),
        eq(pis.recordStatus, 'active'),
      ),
    )
    .orderBy(asc(teams.id), asc(iterations.startDate));
  return rows.some(({ team, iteration }, index) => {
    const schedule = computeTeamIterationSchedule(
      iteration,
      team.id,
      team.sprintOffsetWorkdays,
    );
    const following = rows[index + 1];
    const next =
      following?.team.id === team.id
        ? computeTeamIterationSchedule(
            following.iteration,
            team.id,
            team.sprintOffsetWorkdays,
          ).scheduledStartDate
        : undefined;
    if (date < schedule.scheduledStartDate) return false;
    return (
      date <= buildSprintCalendarDays(schedule, next, date).calendarEndDate
    );
  });
}

export function upsertPlannedOvertime(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const data = validate(schema.UpsertPlannedOvertimeSchema, input);
  const { memberId, date, durationMinutes, note } = data;
  const actor = audit(options);
  return writeOrganization(db, async (tx) => {
    await requireMember(tx, memberId);
    const warnings: ('overlaps_full_day_absence' | 'outside_sprint_window')[] =
      [];
    if (
      await tx.$count(
        absences,
        and(
          eq(absences.memberId, memberId),
          eq(absences.date, date),
          eq(absences.status, 'active'),
          eq(absences.portion, 'full'),
        ),
      )
    )
      warnings.push('overlaps_full_day_absence');
    if (!(await inAssignedSprintWindow(tx, memberId, date)))
      warnings.push('outside_sprint_window');
    const overtime = requireRecord(
      await tx
        .insert(plannedOvertime)
        .values({ ...data, ...actor })
        .onConflictDoUpdate({
          target: [plannedOvertime.memberId, plannedOvertime.date],
          set: {
            durationMinutes,
            note: note ?? null,
            updatedBy: actor.updatedBy,
            updatedAt: new Date(),
          },
        })
        .returning(),
      'Planned overtime',
    );
    return { overtime, warnings };
  });
}

export function deletePlannedOvertime(db: PgliteDatabase, input: unknown) {
  const { memberId, date } = validate(
    schema.DeletePlannedOvertimeQuerySchema,
    input,
  );
  return writeOrganization(db, async (tx) => {
    await requireMember(tx, memberId);
    await tx
      .delete(plannedOvertime)
      .where(
        and(
          eq(plannedOvertime.memberId, memberId),
          eq(plannedOvertime.date, date),
        ),
      );
    return { deleted: true as const, memberId, date };
  });
}

async function validateCeremony(
  tx: Tx,
  {
    teamId,
    iterationId,
    date,
  }: Pick<
    typeof sprintCeremonies.$inferSelect,
    'teamId' | 'iterationId' | 'date'
  >,
) {
  const team = await writableTeam(tx, teamId);
  const { iteration, pi } = requireRecord(
    await tx
      .select({ iteration: iterations, pi: pis })
      .from(iterations)
      .innerJoin(pis, eq(pis.id, iterations.piId))
      .where(eq(iterations.id, iterationId)),
    'Iteration',
  );
  requireActive(pi, 'PI');
  if (team.trainId !== pi.trainId)
    throw new ConflictError(
      'The Team and Iteration must belong to the same ART.',
    );
  if (date !== null) {
    const schedule = computeTeamIterationSchedule(
      iteration,
      teamId,
      team.sprintOffsetWorkdays,
    );
    if (
      !isWeekday(date) ||
      date < schedule.scheduledStartDate ||
      date > schedule.scheduledEndDate
    )
      throw new ValidationError(
        'Ceremony date must fall within the Team’s scheduled Sprint.',
      );
  }
}

export function createCeremony(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const data = validate(schema.CreateCeremonySchema, input);
  return writeOrganization(
    db,
    async (tx) => {
      await validateCeremony(tx, data);
      const ceremony = requireRecord(
        await tx
          .insert(sprintCeremonies)
          .values({ ...data, ...audit(options) })
          .returning(),
        'Ceremony',
      );
      return { ceremony };
    },
    'This Team already has a Daily stand-up for this Sprint.',
  );
}

export function updateCeremony(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  validate(IdPathSchema, { id });
  const data = validate(schema.UpdateCeremonySchema, input);
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx
        .select()
        .from(sprintCeremonies)
        .where(eq(sprintCeremonies.id, id)),
      'Ceremony',
    );
    if (current.isRecurringDaily && data.date !== undefined)
      throw new ValidationError('A Daily stand-up cannot have a date.');
    await validateCeremony(tx, { ...current, ...data });
    const ceremony = requireRecord(
      await tx
        .update(sprintCeremonies)
        .set({ ...data, updatedBy: resolveActor(options.actor) })
        .where(eq(sprintCeremonies.id, id))
        .returning(),
      'Ceremony',
    );
    return { ceremony };
  });
}

export function deleteCeremony(db: PgliteDatabase, id: string) {
  validate(IdPathSchema, { id });
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx
        .select()
        .from(sprintCeremonies)
        .where(eq(sprintCeremonies.id, id)),
      'Ceremony',
    );
    await validateCeremony(tx, { ...current, date: null });
    await tx.delete(sprintCeremonies).where(eq(sprintCeremonies.id, id));
    return { deleted: true as const, id };
  });
}

async function validateAttendees(
  tx: Tx,
  teamId: string,
  date: string,
  wholeTeam: boolean,
  ids: string[],
) {
  if (!isWeekday(date))
    throw new ValidationError('Meeting date must fall Monday through Friday.');
  if (wholeTeam ? ids.length !== 0 : ids.length === 0)
    throw new ValidationError(
      'Use whole-Team attendance or select at least one Member.',
    );
  if (!ids.length) return;
  const roster = await tx
    .select()
    .from(members)
    .where(inArray(members.id, ids));
  if (roster.length !== ids.length)
    throw new NotFoundError('An attendee Member was not found.');
  const assigned = await tx
    .selectDistinct({ id: assignments.memberId })
    .from(assignments)
    .where(
      and(
        eq(assignments.teamId, teamId),
        assignmentOn(date),
        inArray(assignments.memberId, ids),
      ),
    );
  if (assigned.length !== ids.length)
    throw new ConflictError(
      'All attendees must be assigned to this Team on the meeting date.',
    );
}

async function insertAttendees(
  tx: Tx,
  meetingId: string,
  ids: string[],
  options: OrganizationOptions,
) {
  if (ids.length)
    await tx
      .insert(meetingAttendees)
      .values(
        ids.map((memberId) => ({ meetingId, memberId, ...audit(options) })),
      );
}

export function createMeeting(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { attendeeMemberIds = [], ...data } = validate(
    schema.CreateMeetingSchema,
    input,
  );
  return writeOrganization(db, async (tx) => {
    await writableTeam(tx, data.teamId);
    await validateAttendees(
      tx,
      data.teamId,
      data.date,
      data.wholeTeam,
      attendeeMemberIds,
    );
    const meeting = requireRecord(
      await tx
        .insert(meetings)
        .values({ ...data, ...audit(options) })
        .returning(),
      'Meeting',
    );
    await insertAttendees(tx, meeting.id, attendeeMemberIds, options);
    return { meeting: { ...meeting, attendeeMemberIds } };
  });
}

export function updateMeeting(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  validate(IdPathSchema, { id });
  const { attendeeMemberIds, ...data } = validate(
    schema.UpdateMeetingSchema,
    input,
  );
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx.select().from(meetings).where(eq(meetings.id, id)),
      'Meeting',
    );
    await writableTeam(tx, current.teamId);
    const wholeTeam = data.wholeTeam ?? current.wholeTeam;
    const existing = await tx
      .select({ memberId: meetingAttendees.memberId })
      .from(meetingAttendees)
      .where(eq(meetingAttendees.meetingId, id));
    const ids =
      attendeeMemberIds ??
      (wholeTeam ? [] : existing.map(({ memberId }) => memberId));
    await validateAttendees(
      tx,
      current.teamId,
      data.date ?? current.date,
      wholeTeam,
      ids,
    );
    const meeting = requireRecord(
      await tx
        .update(meetings)
        .set({ ...data, updatedBy: resolveActor(options.actor) })
        .where(eq(meetings.id, id))
        .returning(),
      'Meeting',
    );
    if (attendeeMemberIds !== undefined || wholeTeam !== current.wholeTeam) {
      await tx
        .delete(meetingAttendees)
        .where(eq(meetingAttendees.meetingId, id));
      await insertAttendees(tx, id, ids, options);
    }
    return { meeting: { ...meeting, attendeeMemberIds: ids } };
  });
}

export function deleteMeeting(db: PgliteDatabase, id: string) {
  validate(IdPathSchema, { id });
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx.select().from(meetings).where(eq(meetings.id, id)),
      'Meeting',
    );
    await writableTeam(tx, current.teamId);
    await tx.delete(meetings).where(eq(meetings.id, id));
    return { deleted: true as const, id };
  });
}

export function createMilestone(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const data = validate(schema.CreateMilestoneSchema, input);
  return writeOrganization(db, async (tx) => {
    await writableTeam(tx, data.teamId);
    const milestone = requireRecord(
      await tx
        .insert(milestones)
        .values({ ...data, ...audit(options) })
        .returning(),
      'Milestone',
    );
    return { milestone };
  });
}

export function updateMilestone(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: OrganizationOptions = {},
) {
  validate(IdPathSchema, { id });
  const data = validate(schema.UpdateMilestoneSchema, input);
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx.select().from(milestones).where(eq(milestones.id, id)),
      'Milestone',
    );
    await writableTeam(tx, current.teamId);
    const milestone = requireRecord(
      await tx
        .update(milestones)
        .set({ ...data, updatedBy: resolveActor(options.actor) })
        .where(eq(milestones.id, id))
        .returning(),
      'Milestone',
    );
    return { milestone };
  });
}

export function deleteMilestone(db: PgliteDatabase, id: string) {
  validate(IdPathSchema, { id });
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx.select().from(milestones).where(eq(milestones.id, id)),
      'Milestone',
    );
    await writableTeam(tx, current.teamId);
    await tx.delete(milestones).where(eq(milestones.id, id));
    return { deleted: true as const, id };
  });
}
