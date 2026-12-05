import { expect, it } from 'vitest';
import {
  calculateTeamPiCapacity,
  calculateTeamSprintCalendarCapacity,
} from '@/domain/capacity/engine';
import {
  capacityGoldenFixture,
  postFteSprintFixture,
} from '../support/capacity-golden-fixture';

it('reproduces the baseline Palawan PI-2027.1 forecast and budgets', () => {
  // F004: 291.25 days. With post-FTE overhead, Hana loses another 0.75 days per Sprint.
  const view = calculateTeamPiCapacity(capacityGoldenFixture());
  expect(view.iterations.map(({ teamDevDaysRaw }) => teamDevDaysRaw)).toEqual([
    60, 55, 59, 55.5, 58,
  ]);
  expect(
    view.iterations.map(({ forecastSpDisplay }) => forecastSpDisplay),
  ).toEqual([55, 51, 54, 51, 53]);
  expect(view.kpi).toMatchObject({
    piDevDaysRaw: 287.5,
    piDevDaysDisplay: 287.5,
    piForecastSpDisplay: 264,
    piDevHours: 2300,
    eligibleFte: 7.5,
    eligibleMemberCount: 8,
    excludedMemberCount: 2,
    plannedSp: null,
  });
  expect(view.kpi.piForecastSpRaw).toBeCloseTo(264.5, 10);
  expect(
    view.members.find(({ memberId }) => memberId === 'hana')?.cells[0]!
      .devDaysRaw,
  ).toBe(3.5);
  expect(view.iterations[0]!.overheadByCategory[0]!).toEqual({
    categoryId: 'gw',
    hours: 64,
    daysRaw: 8,
  });
  expect(
    view.allocation.rows.map(({ piBudgetSpDisplay }) => piBudgetSpDisplay),
  ).toEqual([147, 40, 37, 20, 20]);
  expect(
    view.iterations.map((_, index) =>
      view.allocation.rows.map(
        ({ byIteration }) => byIteration[index]!.budgetSpDisplay,
      ),
    ),
  ).toEqual([
    [31, 8, 8, 4, 4],
    [28, 8, 7, 4, 4],
    [30, 8, 8, 4, 4],
    [28, 8, 7, 4, 4],
    [30, 8, 7, 4, 4],
  ]);
  expect(view.iterations[4]!.holidayLocations).toContainEqual(
    expect.objectContaining({ code: 'SG', isEstimated: true }),
  );
});

it('distinguishes the individual adjustment from the baseline', () => {
  const view = calculateTeamPiCapacity(capacityGoldenFixture(true));
  expect(view.iterations[2]!).toMatchObject({
    teamDevDaysRaw: 59.5,
    teamDevDaysDisplay: 59.5,
    forecastSpDisplay: 55,
  });
  expect(view.kpi).toMatchObject({
    piDevDaysRaw: 288,
    piDevDaysDisplay: 288,
    piForecastSpDisplay: 265,
  });
  expect(view.kpi.piForecastSpRaw).toBeCloseTo(264.96, 10);
});

it('reconciles post-FTE overhead, leave and planned overtime for one Sprint', () => {
  const input = postFteSprintFixture();
  const calendar = calculateTeamSprintCalendarCapacity(
    input,
    input.iterations[0]!.id,
  );
  const planner = calculateTeamPiCapacity(input);
  expect(calendar.members[0]).toMatchObject({
    sprintOverheadHours: 10,
    sprintDevHours: 28,
  });
  expect(calendar.members[0]?.dailyCells[0]).toMatchObject({
    devHours: 2,
    actualOvertime: { durationMinutes: 180 },
  });
  expect(
    calendar.teamDailyTotals.reduce((sum, day) => sum + day.devHours, 0),
  ).toBe(38);
  expect(calendar.teamSprintDevHours).toBe(planner.iterations[0]?.teamDevHours);
});

it('sums Member capacity after clamping each Member independently', () => {
  const input = postFteSprintFixture();
  const original = input.members[0]!;
  const first = { ...original, fteFactor: 1 };
  const second = { ...first, memberId: 'second' };
  const iteration = input.iterations[0]!;
  input.iterations = [{ ...iteration, endDate: iteration.startDate }];
  input.members = [first, second];
  input.assignments = [
    input.assignments[0]!,
    { ...input.assignments[0]!, memberId: second.memberId },
  ];
  input.absences = [];
  input.plannedOvertime = [];
  input.overheadDeductions = [
    { ...input.overheadDeductions[0]!, deductedHours: 12 },
  ];
  const calendar = calculateTeamSprintCalendarCapacity(input, iteration.id);
  expect(calendar.members.map(({ sprintDevHours }) => sprintDevHours)).toEqual([
    0, 8,
  ]);
  expect(calendar).toMatchObject({
    teamSprintDevHours: 8,
    teamHasClampedMember: true,
  });
});
