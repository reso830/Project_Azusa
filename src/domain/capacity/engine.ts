import { buildSprintCalendarDays } from '../calendar/grid';
import {
  computeTeamIterationSchedule,
  isWeekday,
  type TeamIterationSchedule,
} from '../organization/cadence';
import { resolveEffectiveLocationHolidays } from '../organization/holidays';
import { contributesToDevCapacity } from '../organization/roles';
import {
  aggregatePiCategoryBudgets,
  calculateSprintCategoryBudgets,
} from './budgets';
import { calculateLoad } from './load';
import type {
  CapacityEngineInput,
  CapacityWarning,
  DeductionMode,
  IterationCapacitySummary,
  MemberIterationAvailability,
  MemberIterationBreakdown,
  TeamPiCapacityView,
} from './types';
import { resolveNormalizedVelocity } from './velocity';

export function hoursToMinutes(hours: number) {
  return Math.round(hours * 60);
}

export function getWorkdayMinutes(hoursPerDay: number) {
  return hoursToMinutes(hoursPerDay);
}

export function hoursToDays(hours: number, hoursPerDay: number) {
  return hours / hoursPerDay;
}

export function snapToQuarterHour(hours: number) {
  return Math.floor(hours * 4 + 0.5) / 4;
}

export function computeBulkOverheadDeductionHours(
  mode: DeductionMode,
  value: number,
  hoursPerDay: number,
  availability: Pick<
    MemberIterationAvailability,
    'assignedWeekdays' | 'scheduledWeekdays' | 'availableMinutes'
  >,
) {
  if (availability.scheduledWeekdays === 0) return 0;
  const hours =
    mode === 'fixed_days'
      ? (value * hoursPerDay * availability.assignedWeekdays) /
        availability.scheduledWeekdays
      : (availability.availableMinutes * value) / 6000;
  return snapToQuarterHour(hours);
}

function scheduledWeekdays(schedule: TeamIterationSchedule) {
  const weekdays: string[] = [];
  const day = new Date(`${schedule.scheduledStartDate}T00:00:00Z`);
  const end = Date.parse(`${schedule.scheduledEndDate}T00:00:00Z`);
  while (day.getTime() <= end) {
    const iso = day.toISOString().slice(0, 10);
    if (isWeekday(iso)) weekdays.push(iso);
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return weekdays;
}

type Member = CapacityEngineInput['members'][number];
type AvailabilityInput = Pick<
  CapacityEngineInput,
  'assignments' | 'holidays' | 'absences' | 'suppressedHolidayKeys'
> & {
  member: Pick<Member, 'memberId' | 'location'>;
  schedule: TeamIterationSchedule;
  hoursPerDay: number;
};

export function calculateMemberIterationAvailability(
  input: AvailabilityInput,
): MemberIterationAvailability {
  return resolveMemberAvailability(input).availability;
}

function resolveMemberAvailability({
  member,
  schedule,
  hoursPerDay,
  assignments,
  holidays,
  absences,
  suppressedHolidayKeys,
}: AvailabilityInput) {
  const workdayMinutes = getWorkdayMinutes(hoursPerDay);
  const days = scheduledWeekdays(schedule);
  const memberAssignments = assignments.filter(
    ({ memberId, teamId }) =>
      memberId === member.memberId && teamId === schedule.teamId,
  );
  const isAssigned = (day: string) =>
    memberAssignments.some(
      ({ startDate, endDate }) =>
        startDate <= day && (endDate === null || day <= endDate),
    );
  const assigned = days.filter(isAssigned);
  const assignedSet = new Set(assigned);
  const locationHolidays = resolveEffectiveLocationHolidays(
    holidays.filter(({ locationId }) => locationId === member.location.id),
    suppressedHolidayKeys,
  ).map((holiday) => ({ ...holiday, isEstimated: !holiday.confirmed }));
  const effectiveHolidays = locationHolidays.filter(({ date }) =>
    assignedSet.has(date),
  );
  const activeAbsences = absences.filter(
    ({ memberId, date, status, affectsCapacity }) =>
      memberId === member.memberId &&
      assignedSet.has(date) &&
      status === 'active' &&
      affectsCapacity,
  );
  let holidayMinutes = 0;
  let absenceMinutes = 0;
  const availableByDate = new Map<string, number>();
  for (const day of assigned) {
    const holiday = effectiveHolidays.filter(({ date }) => date === day);
    const holidayFraction = holiday.some(({ portion }) => portion === 'full')
      ? 1
      : holiday.length
        ? 0.5
        : 0;
    const portions = new Set(
      activeAbsences
        .filter(({ date }) => date === day)
        .map(({ portion }) => portion),
    );
    const absenceFraction = portions.has('full') ? 1 : portions.size * 0.5;
    const dayHoliday = holidayFraction * workdayMinutes;
    const dayAbsence =
      Math.min(absenceFraction, 1 - holidayFraction) * workdayMinutes;
    holidayMinutes += dayHoliday;
    absenceMinutes += dayAbsence;
    availableByDate.set(day, workdayMinutes - dayHoliday - dayAbsence);
  }
  const workingMinutes = assigned.length * workdayMinutes - holidayMinutes;
  const availableMinutes = workingMinutes - absenceMinutes;
  const availability: MemberIterationAvailability = {
    scheduledWeekdays: days.length,
    assignedWeekdays: assigned.length,
    scheduledMinutes: assigned.length * workdayMinutes,
    workingMinutes,
    holidayMinutes,
    absenceMinutes,
    availableMinutes,
    workingDaysRaw: workingMinutes / workdayMinutes,
    holidayDaysRaw: holidayMinutes / workdayMinutes,
    absenceDaysRaw: absenceMinutes / workdayMinutes,
    availableDaysRaw: availableMinutes / workdayMinutes,
    holidays: effectiveHolidays,
    absences: activeAbsences,
    hasEstimatedHoliday: effectiveHolidays.some(
      ({ isEstimated }) => isEstimated,
    ),
  };
  return { availability, availableByDate, isAssigned, locationHolidays };
}

function sum<T>(values: readonly T[], valueOf: (value: T) => number) {
  return values.reduce((total, value) => total + valueOf(value), 0);
}

function sumKnown(values: readonly (number | null)[]) {
  return values.length === 0 || values.some((value) => value === null)
    ? null
    : sum(values, (value) => value ?? 0);
}

function displayDays(days: number) {
  return Math.round(days * 10) / 10;
}

type SprintGrid = ReturnType<typeof buildSprintCalendarDays>;

function sprintSchedules(input: CapacityEngineInput) {
  return input.iterations
    .filter(({ piId }) => piId === input.pi.id)
    .map((iteration) =>
      computeTeamIterationSchedule(
        iteration,
        input.team.id,
        input.team.sprintOffsetWorkdays,
      ),
    )
    .sort(
      (a, b) =>
        a.scheduledStartDate.localeCompare(b.scheduledStartDate) ||
        a.iterationId.localeCompare(b.iterationId),
    );
}

function holidayPriority(
  a: CapacityEngineInput['holidays'][number],
  b: CapacityEngineInput['holidays'][number],
) {
  const source = { company: 0, manual: 1, library: 2 };
  return (
    Number(b.portion === 'full') - Number(a.portion === 'full') ||
    source[a.source] - source[b.source] ||
    a.name.localeCompare(b.name) ||
    a.id.localeCompare(b.id)
  );
}

function memberExclusion(
  member: Member,
  schedule: TeamIterationSchedule,
  today: string,
) {
  if (!contributesToDevCapacity(member.role)) return 'role';
  if (member.recordStatus === 'archived' && schedule.scheduledEndDate >= today)
    return 'archived';
  return null;
}

function makeMemberCell(
  input: CapacityEngineInput,
  member: Member,
  schedule: TeamIterationSchedule,
  grid: SprintGrid,
) {
  const { team, today } = input;
  const { availability, availableByDate, isAssigned, locationHolidays } =
    resolveMemberAvailability({
      ...input,
      member,
      schedule,
      hoursPerDay: team.hoursPerDay,
    });
  const exclusionReason =
    availability.assignedWeekdays === 0 &&
    !input.plannedOvertime?.some(
      ({ memberId, date }) =>
        memberId === member.memberId &&
        date >= grid.calendarStartDate &&
        date <= grid.calendarEndDate &&
        isAssigned(date),
    )
      ? 'unassigned'
      : memberExclusion(member, schedule, today);
  const overheadDeductions =
    exclusionReason === null
      ? input.overheadDeductions
          .filter(
            (row) =>
              row.teamId === team.id &&
              row.memberId === member.memberId &&
              row.iterationId === schedule.iterationId,
          )
          .map(({ categoryId, deductedHours, source }) => ({
            categoryId,
            deductedHours,
            source,
            daysRaw: hoursToDays(deductedHours, team.hoursPerDay),
          }))
      : [];
  const overheadMinutes = sum(overheadDeductions, ({ deductedHours }) =>
    hoursToMinutes(deductedHours),
  );
  const remainingMinutes = availability.availableMinutes - overheadMinutes;
  const hasOverDeductedWarning =
    exclusionReason === null && remainingMinutes < 0;
  const preFteMinutes =
    exclusionReason === null ? Math.max(0, remainingMinutes) : 0;
  const eligible = exclusionReason === null;
  const ceremonies =
    input.ceremonies?.filter(
      ({ teamId, iterationId }) =>
        teamId === team.id && iterationId === schedule.iterationId,
    ) ?? [];
  const meetings =
    input.meetings?.filter(
      ({ teamId, wholeTeam, attendeeMemberIds }) =>
        teamId === team.id &&
        (wholeTeam || attendeeMemberIds?.includes(member.memberId)),
    ) ?? [];
  const overtime =
    input.plannedOvertime?.filter(
      ({ memberId }) => memberId === member.memberId,
    ) ?? [];
  const memberAbsences = input.absences.filter(
    ({ memberId }) => memberId === member.memberId,
  );
  const dailyCells = grid.days.map(({ date, isWeekend }) => {
    const assigned = isAssigned(date);
    const dayHolidays = assigned
      ? locationHolidays
          .filter((holiday) => holiday.date === date)
          .sort(holidayPriority)
      : [];
    const absences = assigned
      ? memberAbsences.filter((absence) => absence.date === date)
      : [];
    const overtimeEntry = assigned
      ? (overtime.find((entry) => entry.date === date) ?? null)
      : null;
    const ceremonyMinutes =
      assigned && !isWeekend
        ? sum(
            ceremonies.filter(
              (event) => event.isRecurringDaily || event.date === date,
            ),
            (event) => event.durationMinutes,
          )
        : 0;
    const meetingMinutes =
      assigned && !isWeekend
        ? sum(
            meetings.filter((event) => event.date === date),
            (event) => event.durationMinutes,
          )
        : 0;
    const dayAvailability = availableByDate.get(date) ?? 0;
    const availablePostFte = dayAvailability * member.fteFactor;
    const events = ceremonyMinutes + meetingMinutes;
    const effectiveEvents = eligible ? Math.min(availablePostFte, events) : 0;
    const overtimeMinutes = eligible
      ? (overtimeEntry?.durationMinutes ?? 0)
      : 0;
    const devMinutes =
      eligible && assigned
        ? availablePostFte - effectiveEvents + overtimeMinutes
        : null;
    const warnings: CapacityWarning[] =
      eligible && dayAvailability > 0 && events > availablePostFte
        ? ['events_exceed_day']
        : [];
    return {
      cell: {
        date,
        assigned,
        holiday: dayHolidays[0] ?? null,
        absences,
        overtime: overtimeEntry,
        ceremonyMinutes,
        meetingMinutes,
        devMinutes,
        devHours: devMinutes === null ? null : devMinutes / 60,
        warnings,
      },
      effectiveEvents,
      overtimeMinutes,
    };
  });
  const workdayMinutes = getWorkdayMinutes(team.hoursPerDay);
  const calendarEventMinutes = sum(dailyCells, (day) => day.effectiveEvents);
  const overtimeMinutes = sum(dailyCells, (day) => day.overtimeMinutes);
  const postFteMinutes = preFteMinutes * member.fteFactor;
  const hasDayWarning = dailyCells.some(({ cell }) => cell.warnings.length > 0);
  const afterEvents = postFteMinutes - calendarEventMinutes;
  // Summing separately scaled days can accumulate floating-point error at fractional FTE.
  const epsilon =
    Number.EPSILON *
    Math.max(postFteMinutes, calendarEventMinutes) *
    dailyCells.length;
  const hasSprintWarning = afterEvents < -epsilon;
  const devMinutesRaw =
    (afterEvents > epsilon ? afterEvents : 0) + overtimeMinutes;
  const devDaysRaw = devMinutesRaw / workdayMinutes;
  const warnings: CapacityWarning[] = [];
  if (hasOverDeductedWarning) warnings.push('over_deducted');
  if (hasDayWarning) warnings.push('events_exceed_day');
  if (hasSprintWarning) warnings.push('events_exceed_sprint');
  const breakdown: MemberIterationBreakdown = {
    ...availability,
    iterationId: schedule.iterationId,
    exclusionReason,
    overheadDeductions,
    overheadMinutes,
    overheadDaysRaw: hoursToDays(overheadMinutes / 60, team.hoursPerDay),
    preFteMinutes,
    devDaysRaw,
    devHours:
      calendarEventMinutes === 0 && overtimeMinutes === 0
        ? devDaysRaw * team.hoursPerDay
        : devMinutesRaw / 60,
    devMinutes: Math.round(devMinutesRaw),
    hasOverDeductedWarning,
    calendarEventMinutes,
    calendarEventDaysRaw: calendarEventMinutes / workdayMinutes,
    overtimeMinutes,
    overtimeDaysRaw: overtimeMinutes / workdayMinutes,
    hasEventsWarning: hasDayWarning || hasSprintWarning,
    warnings,
  };
  return { breakdown, dailyCells };
}

export function calculateTeamPiCapacity(
  input: CapacityEngineInput,
): TeamPiCapacityView {
  const { team, pi, today } = input;
  const schedules = sprintSchedules(input);
  const grids = schedules.map((schedule, index) =>
    buildSprintCalendarDays(
      schedule,
      schedules[index + 1]?.scheduledStartDate,
      today,
    ),
  );
  const velocityInputs = {
    piOverride: input.piVelocityOverride,
    completedSprints: input.completedSprintHistory ?? [],
    seedValue: team.seedNormalizedVelocity,
  };
  const velocity = resolveNormalizedVelocity(velocityInputs);
  const assigned = input.members
    .map((member) => ({
      member,
      cells: schedules.map(
        (schedule, index) =>
          makeMemberCell(input, member, schedule, grids[index]!).breakdown,
      ),
    }))
    .filter(({ member, cells }) =>
      cells.length > 0
        ? cells.some(({ exclusionReason }) => exclusionReason !== 'unassigned')
        : input.assignments.some(
            ({ memberId, teamId, startDate, endDate }) =>
              memberId === member.memberId &&
              teamId === team.id &&
              startDate <= today &&
              (endDate === null || today <= endDate),
          ),
    );
  const members: TeamPiCapacityView['members'] = [];
  const excludedMembers: TeamPiCapacityView['excludedMembers'] = [];
  for (const { member, cells } of assigned) {
    const roleEligible = contributesToDevCapacity(member.role);
    const eligible = cells.filter(
      ({ exclusionReason }) => exclusionReason === null,
    );
    const include = cells.length
      ? eligible.length > 0
      : roleEligible && member.recordStatus === 'active';
    const excludedIterationIds = cells
      .filter(
        ({ exclusionReason }) =>
          exclusionReason === 'role' || exclusionReason === 'archived',
      )
      .map(({ iterationId }) => iterationId);
    if (!include || excludedIterationIds.length > 0) {
      excludedMembers.push({
        memberId: member.memberId,
        fullName: member.fullName,
        initials: member.initials,
        role: member.role,
        locationCode: member.location.code,
        exclusionReason: roleEligible ? 'archived' : 'role',
        excludedIterationIds,
      });
    }
    if (!include) continue;
    members.push({
      ...member,
      cells,
      piDevDaysRaw: sum(eligible, (cell) => cell.devDaysRaw),
      piDevHours: sum(eligible, (cell) => cell.devHours),
      piWorkingDaysRaw: sum(eligible, (cell) => cell.workingDaysRaw),
      piHolidayDaysRaw: sum(eligible, (cell) => cell.holidayDaysRaw),
      piAbsenceDaysRaw: sum(eligible, (cell) => cell.absenceDaysRaw),
      piOverheadDaysRaw: sum(eligible, (cell) => cell.overheadDaysRaw),
    });
  }

  const categoryOrder = [...input.overheadCategories].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder || a.categoryId.localeCompare(b.categoryId),
  );
  const iterations = schedules.map<IterationCapacitySummary>(
    (schedule, index) => {
      const { iterationId, scheduledStartDate, scheduledEndDate } = schedule;
      const weekdayCount = scheduledWeekdays(schedule).length;
      const eligible = members
        .map((member) => ({ member, cell: member.cells[index]! }))
        .filter(({ cell }) => cell.exclusionReason === null);
      const sprintOverride = input.sprintVelocityOverrides?.get(iterationId);
      const sprintVelocity =
        sprintOverride == null
          ? velocity
          : resolveNormalizedVelocity({ ...velocityInputs, sprintOverride });
      const teamDevDaysRaw = sum(eligible, ({ cell }) => cell.devDaysRaw);
      const forecastSpRaw =
        sprintVelocity.value === null
          ? null
          : teamDevDaysRaw * sprintVelocity.value;
      const forecastSpDisplay =
        forecastSpRaw === null ? null : Math.round(forecastSpRaw);
      const plannedSp = input.plannedSpByIteration?.get(iterationId) ?? null;
      const holidayLocations = new Map<
        string,
        IterationCapacitySummary['holidayLocations'][number]
      >();
      const hoursByCategory = new Map<string, number>();
      for (const { member, cell } of eligible) {
        if (cell.holidays.length) {
          const { location } = member;
          holidayLocations.set(location.id, {
            ...location,
            isEstimated:
              cell.hasEstimatedHoliday ||
              (holidayLocations.get(location.id)?.isEstimated ?? false),
          });
        }
        for (const { categoryId, deductedHours } of cell.overheadDeductions) {
          hoursByCategory.set(
            categoryId,
            (hoursByCategory.get(categoryId) ?? 0) + deductedHours,
          );
        }
      }
      return {
        ...schedule,
        scheduledWeekdays: weekdayCount,
        isCurrent: scheduledStartDate <= today && today <= scheduledEndDate,
        eligibleFte:
          weekdayCount === 0
            ? 0
            : sum(
                eligible,
                ({ member, cell }) => member.fteFactor * cell.assignedWeekdays,
              ) / weekdayCount,
        holidayLocations: [...holidayLocations.values()],
        teamDevDaysRaw,
        teamDevDaysDisplay: displayDays(teamDevDaysRaw),
        teamDevHours: sum(eligible, ({ cell }) => cell.devHours),
        teamAvailableDaysRaw: sum(
          eligible,
          ({ cell }) => cell.availableDaysRaw,
        ),
        teamAbsenceDaysRaw: sum(eligible, ({ cell }) => cell.absenceDaysRaw),
        overheadByCategory: categoryOrder.map(({ categoryId }) => {
          const hours = hoursByCategory.get(categoryId) ?? 0;
          return {
            categoryId,
            hours,
            daysRaw: hoursToDays(hours, team.hoursPerDay),
          };
        }),
        velocity: sprintVelocity,
        forecastSpRaw,
        forecastSpDisplay,
        plannedSp,
        load:
          plannedSp === null || forecastSpDisplay === null
            ? null
            : calculateLoad(plannedSp, forecastSpDisplay),
      };
    },
  );

  const overheadCategories = categoryOrder.map((category, index) => {
    const byIteration = iterations.map(
      ({ iterationId, overheadByCategory }) => {
        const { hours, daysRaw } = overheadByCategory[index]!;
        return { iterationId, hours, daysRaw };
      },
    );
    const piTotalHours = sum(byIteration, ({ hours }) => hours);
    return {
      ...category,
      piTotalHours,
      piTotalDaysRaw: hoursToDays(piTotalHours, team.hoursPerDay),
      byIteration,
    };
  });
  const sprintBudgets = iterations.map(({ forecastSpDisplay, forecastSpRaw }) =>
    calculateSprintCategoryBudgets(
      forecastSpDisplay,
      forecastSpRaw,
      input.allocation,
    ),
  );
  const piBudgets = aggregatePiCategoryBudgets(sprintBudgets);
  const { items, ...allocation } = input.allocation;
  const rows = items.map((category) => {
    const piBudget = piBudgets?.find(
      ({ categoryId }) => categoryId === category.categoryId,
    );
    const planned = input.plannedSpByCategoryAndIteration?.get(
      category.categoryId,
    );
    const byIteration = iterations.map(({ iterationId }, index) => {
      const budget = sprintBudgets[index]?.find(
        ({ categoryId }) => categoryId === category.categoryId,
      );
      const plannedSp = planned?.get(iterationId) ?? null;
      const budgetSpDisplay = budget?.budgetSpDisplay ?? null;
      return {
        iterationId,
        plannedSp,
        budgetSpRaw: budget?.budgetSpRaw ?? null,
        budgetSpDisplay,
        load:
          plannedSp === null || budgetSpDisplay === null
            ? null
            : calculateLoad(plannedSp, budgetSpDisplay),
      };
    });
    return {
      ...category,
      byIteration,
      piBudgetSpRaw: piBudget?.budgetSpRaw ?? null,
      piBudgetSpDisplay: piBudget?.budgetSpDisplay ?? null,
      piPlannedSp: sumKnown(byIteration.map(({ plannedSp }) => plannedSp)),
    };
  });
  const plannedSp = sumKnown(
    iterations.map((iteration) => iteration.plannedSp),
  );
  const piDevDaysRaw = sum(iterations, (iteration) => iteration.teamDevDaysRaw);
  const piWeekdays = sum(
    iterations,
    (iteration) => iteration.scheduledWeekdays,
  );
  return {
    team,
    pi,
    velocity,
    iterations,
    members,
    excludedMembers,
    overheadCategories,
    allocation: { ...allocation, rows },
    readOnly:
      team.recordStatus === 'archived' ||
      team.trainRecordStatus === 'archived' ||
      pi.recordStatus === 'archived',
    kpi: {
      plannedSp,
      plannedSpStatus: plannedSp === null ? 'not_yet_available' : 'available',
      piDevDaysRaw,
      piDevDaysDisplay: displayDays(piDevDaysRaw),
      piDevHours: sum(iterations, (iteration) => iteration.teamDevHours),
      piForecastSpRaw: sumKnown(
        iterations.map((iteration) => iteration.forecastSpRaw),
      ),
      piForecastSpDisplay: sumKnown(
        iterations.map((iteration) => iteration.forecastSpDisplay),
      ),
      eligibleFte:
        piWeekdays === 0
          ? sum(members, (member) => member.fteFactor)
          : sum(
              iterations,
              ({ scheduledWeekdays, eligibleFte }) =>
                scheduledWeekdays * eligibleFte,
            ) / piWeekdays,
      eligibleMemberCount: members.length,
      totalAssignedMemberCount: assigned.length,
      excludedMemberCount: assigned.length - members.length,
    },
  };
}

export function calculateTeamSprintCalendarCapacity(
  input: CapacityEngineInput,
  iterationId: string,
) {
  const schedules = sprintSchedules(input);
  const index = schedules.findIndex(
    (schedule) => schedule.iterationId === iterationId,
  );
  const schedule = schedules[index];
  if (!schedule)
    throw new RangeError(
      `Iteration ${iterationId} does not belong to PI ${input.pi.id}`,
    );

  const { team, pi, today } = input;
  const { days, isoWeeks, ...window } = buildSprintCalendarDays(
    schedule,
    schedules[index + 1]?.scheduledStartDate,
    today,
  );
  const piCommitment = input.commitments?.pi;
  const sprintCommitment = input.commitments?.sprint;
  const piBaseline = piCommitment?.byIteration.get(iterationId);
  const sprintBaseline = sprintCommitment?.byIteration.get(iterationId);
  const roster = input.members
    .filter(({ memberId }) =>
      input.assignments.some(
        (assignment) =>
          assignment.memberId === memberId &&
          assignment.teamId === team.id &&
          assignment.startDate <= window.calendarEndDate &&
          (assignment.endDate === null ||
            assignment.endDate >= window.calendarStartDate),
      ),
    )
    .map((member) => ({
      member,
      ...makeMemberCell(input, member, schedule, { ...window, days, isoWeeks }),
    }));
  const eligible = roster.filter(
    ({ breakdown }) => breakdown.exclusionReason === null,
  );
  const members = roster.map(({ member, breakdown, dailyCells }) => {
    const contributes = memberExclusion(member, schedule, today) === null;
    const sprintDevHours = contributes ? breakdown.devHours : null;
    const piMinutes = piBaseline?.get(member.memberId);
    const sprintMinutes = sprintBaseline?.get(member.memberId);
    return {
      ...member,
      contributesToDevCapacity: contributes,
      dailyCells: dailyCells.map(({ cell }) =>
        contributes && cell.assigned && cell.devMinutes === null
          ? { ...cell, devMinutes: 0, devHours: 0 }
          : cell,
      ),
      sprintOverheadHours: breakdown.overheadMinutes / 60,
      sprintOverheadPostFteHours:
        (breakdown.overheadMinutes * member.fteFactor) / 60,
      sprintOvertimeMinutes: breakdown.overtimeMinutes,
      sprintDevHours,
      sprintDevDaysRaw: contributes ? breakdown.devDaysRaw : null,
      warnings: breakdown.warnings,
      vsPiHours:
        sprintDevHours !== null && piMinutes !== undefined
          ? sprintDevHours - piMinutes / 60
          : null,
      vsSprintHours:
        sprintDevHours !== null && sprintMinutes !== undefined
          ? sprintDevHours - sprintMinutes / 60
          : null,
      isNewSincePiCommitment:
        contributes && piBaseline !== undefined && piMinutes === undefined,
      isNewSinceSprintCommitment:
        contributes &&
        sprintBaseline !== undefined &&
        sprintMinutes === undefined,
    };
  });
  const locationIds = new Set(roster.map(({ member }) => member.location.id));
  const holidays = resolveEffectiveLocationHolidays(
    input.holidays,
    input.suppressedHolidayKeys,
  )
    .filter(
      ({ locationId, date }) =>
        locationIds.has(locationId) &&
        date >= window.calendarStartDate &&
        date <= window.calendarEndDate,
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.locationId.localeCompare(b.locationId) ||
        holidayPriority(a, b),
    );
  const seenHolidayDates = new Set<string>();
  const holidayRows = holidays.map((holiday) => {
    const key = JSON.stringify([holiday.locationId, holiday.date]);
    const isPrimary = !seenHolidayDates.has(key);
    seenHolidayDates.add(key);
    const devDaysLost =
      isPrimary && isWeekday(holiday.date)
        ? sum(eligible, ({ member, breakdown }) =>
            breakdown.holidays.some(({ id }) => id === holiday.id)
              ? member.fteFactor * (holiday.portion === 'full' ? 1 : 0.5)
              : 0,
          )
        : 0;
    return {
      ...holiday,
      locationCode: roster.find(
        ({ member }) => member.location.id === holiday.locationId,
      )!.member.location.code,
      devDaysLost,
    };
  });
  const teamSprintDevHours = sum(
    eligible,
    ({ breakdown }) => breakdown.devHours,
  );
  const teamDelta = (baseline: ReadonlyMap<string, number> | undefined) =>
    baseline
      ? teamSprintDevHours -
        sum([...baseline.values()], (minutes) => minutes) / 60
      : null;
  const ceremonies =
    input.ceremonies?.filter(
      (event) => event.teamId === team.id && event.iterationId === iterationId,
    ) ?? [];
  const meetings =
    input.meetings?.filter(
      (event) =>
        event.teamId === team.id &&
        event.date >= window.calendarStartDate &&
        event.date <= window.calendarEndDate,
    ) ?? [];
  return {
    team,
    pi,
    today,
    readOnly:
      team.recordStatus === 'archived' ||
      team.trainRecordStatus === 'archived' ||
      pi.recordStatus === 'archived',
    iteration: { ...schedule, ...window },
    isoWeeks,
    commitments: {
      pi: {
        committed: piCommitment !== undefined,
        committedAt: piCommitment?.committedAt ?? null,
      },
      sprint: {
        committed: sprintBaseline !== undefined,
        committedAt: sprintBaseline
          ? (sprintCommitment?.committedAt ?? null)
          : null,
      },
    },
    days: days.map((day) => {
      const datedCeremonies = ceremonies.filter(
        (event) => !event.isRecurringDaily && event.date === day.date,
      );
      return {
        ...day,
        hasCeremony: datedCeremonies.length > 0,
        hasMeeting: meetings.some((event) => event.date === day.date),
        ceremonies: datedCeremonies,
      };
    }),
    members,
    holidays: holidayRows,
    ceremonies,
    meetings,
    teamDailyTotals: days.map(({ date }, dayIndex) => ({
      date,
      devHours: sum(
        members,
        (member) => member.dailyCells[dayIndex]?.devHours ?? 0,
      ),
    })),
    teamSprintOverheadHours: sum(
      members,
      (member) => member.sprintOverheadHours,
    ),
    teamSprintOverheadPostFteHours: sum(
      members,
      (member) => member.sprintOverheadPostFteHours,
    ),
    teamSprintOvertimeMinutes: sum(
      members,
      (member) => member.sprintOvertimeMinutes,
    ),
    teamSprintDevHours,
    teamSprintDevDaysRaw: sum(
      eligible,
      ({ breakdown }) => breakdown.devDaysRaw,
    ),
    teamHasClampedMember: eligible.some(
      ({ breakdown }) =>
        breakdown.warnings.includes('over_deducted') ||
        breakdown.warnings.includes('events_exceed_sprint'),
    ),
    teamVsPiHours: teamDelta(piBaseline),
    teamVsSprintHours: teamDelta(sprintBaseline),
  };
}
