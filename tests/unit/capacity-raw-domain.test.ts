import { expect, it } from 'vitest';
import { calculateTeamPiCapacity } from '@/domain/capacity/engine';
import {
  computePiBriefLoad,
  computePiBriefRawCapacity,
} from '@/domain/capacity/raw';
import { computePlannedSpBreakdown } from '@/domain/pi-board/buffers';
import { postFteSprintFixture } from '../support/capacity-golden-fixture';
import { expectPureDomainImports } from '../support/domain-imports';

it('keeps Raw capacity imports inside the domain and Zod', () => {
  expectPureDomainImports('src/domain/capacity/raw.ts');
});

function reconciledView() {
  const view = calculateTeamPiCapacity(postFteSprintFixture());
  const member = view.members[0]!;
  member.fteFactor = 1;
  // Represent the fixture's aggregate minutes in one eligible cell.
  Object.assign(member.cells[0]!, {
    scheduledMinutes: 371.3 * 480,
    holidayMinutes: 9.5 * 480,
    absenceMinutes: 18 * 480,
    overtimeMinutes: 0,
  });
  view.overheadCategories[0]!.piTotalDaysRaw = 37;
  view.overheadCategories[1]!.piTotalDaysRaw = 18.8;
  Object.assign(view.kpi, {
    piDevDaysRaw: 288,
    plannedSp: 242,
    piForecastSpRaw: 265,
  });
  return view;
}

it('scales only development by the planned SP ratio and bands against gross days', () => {
  const view = reconciledView();
  const raw = computePiBriefRawCapacity(view);
  expect(raw).toMatchObject({
    mode: 'planned_utilization',
    label: 'Capacity utilization',
    band: 'green',
    grossFteDays: 371.3,
  });
  expect(raw.rows[0]!.days).toBeCloseTo(263, 1);
  expect(raw.totalUsedDays).toBeCloseTo(346.3, 1);
  expect(raw.utilizationPct).toBeCloseTo(93.3, 1);
  view.kpi.piForecastSpRaw = 100;
  view.kpi.plannedSp = 115;
  expect(computePiBriefRawCapacity(view)).toMatchObject({
    band: 'green',
    utilizationPct: expect.closeTo(111.6, 1),
  });
  view.kpi.plannedSp = 120;
  expect(computePiBriefRawCapacity(view)).toMatchObject({
    band: 'red',
    utilizationPct: expect.closeTo(115.5, 1),
  });
});

it('reconciles half FTE, absences, holidays and unscaled planned overtime with the engine', () => {
  const input = postFteSprintFixture();
  const view = calculateTeamPiCapacity({
    ...input,
    holidays: [
      {
        id: 'holiday',
        locationId: input.members[0]!.location.id,
        date: '2027-01-05',
        name: 'Local holiday',
        portion: 'full',
        source: 'manual',
        confirmed: true,
      },
    ],
  });
  const raw = computePiBriefRawCapacity(view);
  expect(raw.grossFteDays).toBe(5.25);
  expect(raw.rows.map((row) => row.days)).toEqual([3, 0.75, 0.5, 0.5, 0.5]);
  expect(raw.totalUsedDays).toBe(raw.grossFteDays);
  expect(raw.hasOverDeductedWarning).toBe(false);
});

it('retains archived overhead deducted by the engine but omits unused archives', () => {
  const input = postFteSprintFixture();
  const [general, training] = input.overheadCategories;
  const view = calculateTeamPiCapacity({
    ...input,
    overheadCategories: [
      { ...general!, recordStatus: 'archived' },
      training!,
      { ...general!, categoryId: 'unused', recordStatus: 'archived' },
    ],
  });
  view.kpi.plannedSp = view.kpi.piForecastSpRaw;
  const raw = computePiBriefRawCapacity(view);
  expect(raw.rows.map((row) => row.key)).toEqual([
    'dev_work',
    'overhead:gw',
    'overhead:training',
    'leaves',
    'holidays',
  ]);
  expect(raw.rows[1]!.days).toBe(0.75);
  expect(raw.totalUsedDays).toBe(raw.grossFteDays);
  expect(raw.utilizationPct).toBe(100);
});

it('retains actual overhead names, colours and days when development is clamped', () => {
  const input = postFteSprintFixture();
  const view = calculateTeamPiCapacity({
    ...input,
    overheadCategories: [
      { ...input.overheadCategories[0]!, name: 'Support', color: '#123456' },
    ],
    overheadDeductions: [
      { ...input.overheadDeductions[0]!, categoryId: 'gw', deductedHours: 64 },
    ],
  });
  const raw = computePiBriefRawCapacity(view);
  expect(raw.hasOverDeductedWarning).toBe(true);
  expect(raw.rows).toHaveLength(4);
  expect(raw.rows[1]).toMatchObject({
    key: 'overhead:gw',
    label: 'Support',
    color: '#123456',
    days: 8,
  });
});

it.each([
  [0, 242],
  [null, 242],
  [265, null],
])(
  'shows development share for forecast %s and plan %s',
  (forecast, planned) => {
    const view = reconciledView();
    view.kpi.piForecastSpRaw = forecast;
    view.kpi.plannedSp = planned;
    const raw = computePiBriefRawCapacity(view);
    expect(raw).toMatchObject({
      mode: 'available_capacity',
      label: 'Available capacity',
      band: 'none',
      totalUsedDays: 371.3,
    });
    expect(raw.rows[0]).toMatchObject({
      label: 'Available development',
      days: 288,
    });
    expect(raw.utilizationPct).toBeCloseTo((288 / 371.3) * 100);
    for (const row of raw.rows)
      expect(row.sharePct).toBeCloseTo((row.days / 371.3) * 100);
  },
);

it('ignores excluded cells and leaves shares undefined at zero gross days', () => {
  const view = reconciledView();
  Object.assign(view.members[0]!.cells[0]!, {
    exclusionReason: 'unassigned',
    hasOverDeductedWarning: true,
  });
  const raw = computePiBriefRawCapacity(view);
  expect(raw).toMatchObject({
    grossFteDays: 0,
    utilizationPct: null,
    band: 'none',
    hasOverDeductedWarning: false,
  });
  expect(raw.rows.every((row) => row.sharePct === null)).toBe(true);
});

it('includes reserved buffer once in non-stretch and uses neutral missing Sprint loads', () => {
  const breakdown = computePlannedSpBreakdown(
    [
      { commitmentType: 'committed', sizeSp: 30 },
      { commitmentType: 'stretch', sizeSp: 8 },
    ],
    [{ sizeSp: 6, status: 'reserved' }],
  );
  expect(breakdown).toEqual({
    committedBaseSp: 36,
    bufferSp: 6,
    stretchSp: 8,
    plannedSp: 44,
  });
  expect(computePiBriefLoad(breakdown.plannedSp, 51)).toEqual({
    loadPct: expect.closeTo(86, 0),
    band: 'green',
  });
  expect(computePiBriefLoad(38, 53)).toEqual({
    loadPct: expect.closeTo(72, 0),
    band: 'amber',
  });
  for (const sp of [85, 115])
    expect(computePiBriefLoad(sp, 100).band).toBe('green');
  for (const forecast of [0, null])
    expect(computePiBriefLoad(44, forecast)).toEqual({
      loadPct: null,
      band: 'none',
    });
});
