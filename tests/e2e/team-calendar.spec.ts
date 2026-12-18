import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import type { TeamPiCapacityView } from '../../src/domain/capacity/types';
import {
  type AnnualHolidays,
  calendarDates as dates,
  calendarTest as test,
  populateCalendar,
  requestJson,
  warmCalendarMutationRoutes,
} from '../support/calendar-browser-fixture';
import { createHolidayMonthPis } from '../support/holiday-management-fixture';

test.beforeAll(async ({ request }) => {
  await warmCalendarMutationRoutes(request);
});

const sprintCalendar = (page: Page) =>
  page.getByRole('table', { name: 'Sprint calendar' });
const memberCell = (page: Page, date: string, member = 'Ana Bautista') =>
  sprintCalendar(page).getByRole('button', { name: `${member} · ${date}` });
const memberValue = (page: Page, date: string, member?: string) =>
  memberCell(page, date, member).locator('span[id$="-value"]');
const dateHeader = (page: Page, date: string) =>
  sprintCalendar(page).getByRole('button', { name: `Milestones for ${date}` });
const card = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });
const addIn = (page: Page, name: string) =>
  card(page, name).getByRole('button', { name: '+ Add', exact: true });
const hoursView = (page: Page) =>
  page.getByRole('radio', { name: 'Dev hours' });

async function inspectAxe(page: Page, state: string) {
  await expect(page).toHaveTitle(/ · Azusa$/);
  const report = await new AxeBuilder({ page }).analyze();
  expect(
    report.violations.map(({ id, nodes }) => ({
      id,
      nodeCount: nodes.length,
      sample: nodes.slice(0, 6).map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    })),
    state,
  ).toEqual([]);
}

test('Workflow edits Sprint availability, events and milestones and reconciles Capacity', async ({
  page,
  calendar,
  request,
}) => {
  test.setTimeout(180_000);
  const [first, threeWeeks, fourWeeks, nextPiSprint] = calendar.iterations;
  await page.goto(`/calendar?${calendar.query()}`);
  await expect(sprintCalendar(page)).toBeVisible();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(
    page.getByText('PI not started · capacity is live', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Sprint not started', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Sprint planning' }),
  ).toHaveAttribute('href', '/sprint-planning');
  const capacityLink = page.getByRole('link', {
    name: 'Capacity planner',
    exact: true,
  });
  await expect(capacityLink).toHaveAttribute('href', /^\/capacity(?:\?|$)/);
  const context = page.getByRole('navigation', { name: 'Context' });
  async function select(kind: string, name: string) {
    await context
      .getByRole('button', { name: new RegExp(`Switch ${kind}`) })
      .click();
    await page
      .getByRole('menu', { name: `Switch ${kind}` })
      .getByRole('menuitemradio', { name: new RegExp(`^${name}(?: |$)`) })
      .click();
  }
  const weeks = sprintCalendar(page).getByRole('columnheader', {
    name: /^CW\d{2}$/,
  });
  for (const sprint of [threeWeeks!, fourWeeks!, first!]) {
    await select('Sprint', sprint.name);
    await expect(dateHeader(page, sprint.startDate)).toBeVisible();
    await expect(weeks).toHaveCount(sprint.weeks);
  }
  await select('Team', 'Offset team');
  await expect(memberCell(page, dates.next, 'Ari Santos')).toBeVisible();
  await expect(dateHeader(page, dates.first)).toHaveCount(0);
  await expect(weeks).toHaveCount(3);
  for (const [index, span] of ['6', '7', '1'].entries()) {
    await expect(weeks.nth(index)).toHaveAttribute('colspan', span);
  }
  await select('PI', 'Next calendar PI');
  await expect(
    context.getByRole('button', { name: /Switch Sprint/ }),
  ).toContainText(nextPiSprint!.name);
  await expect(memberCell(page, '2037-04-28', 'Ari Santos')).toBeVisible();
  await select('Team', 'Calendar team');
  await select('PI', 'Calendar PI');
  await expect(memberCell(page, dates.first)).toBeVisible();

  const key = page.getByRole('complementary', { name: 'Key' });
  const types = (await calendar.read()).absenceTypes;
  expect(types.map(({ code }) => code)).toEqual([
    'AL',
    'BT',
    'HD',
    'ON_SITE',
    'SL',
    'WFH',
  ]);
  for (const { code, name } of types) {
    await expect(
      key
        .getByRole('listitem')
        .filter({ hasText: name })
        .getByText(code, { exact: true }),
    ).toHaveCount(2);
  }

  const entry = page.getByRole('dialog', {
    name: /^(Add entry|Edit entry|Day entries)$/,
  });
  const entryButton = (name: string | RegExp) =>
    entry.getByRole('button', { name, exact: typeof name === 'string' });
  async function openAdd(date: string) {
    await memberCell(page, date).click();
    if (await entry.getByRole('heading', { name: 'Edit entry' }).isVisible())
      await entryButton('View day entries').click();
    if (await entry.getByRole('heading', { name: 'Day entries' }).isVisible())
      await entryButton('Add entry').click();
  }
  async function addAbsence(date: string, code: string, planned = true) {
    await openAdd(date);
    await entry
      .getByRole('combobox', { name: 'Type', exact: true })
      .selectOption(calendar.absenceTypeId(code));
    if (!planned)
      await entry
        .getByRole('radio', { name: 'Unplanned', exact: true })
        .check();
    await entryButton('Add day off').click();
    await expect(entry).toBeHidden();
    await expect(memberCell(page, date)).toContainText(code);
  }
  await addAbsence(dates.first, 'AL');
  await expect(memberCell(page, dates.first)).toHaveCSS(
    'background-color',
    'rgb(255, 200, 200)',
  );
  await page.reload();
  await memberCell(page, dates.first).click();
  await expect(
    entry.getByRole('heading', { name: 'Edit entry' }),
  ).toBeVisible();
  await expect(entryButton('Cancel leave')).toBeVisible();
  await expect(entryButton('Reactivate')).toHaveCount(0);
  await entry.getByLabel('Date', { exact: true }).fill(dates.dayOff);
  await entryButton('Save').click();
  await expect(entry).toBeHidden();
  await expect(memberCell(page, dates.first)).not.toContainText('AL');
  await expect(memberCell(page, dates.dayOff)).toContainText('AL');
  await page.reload();
  await memberCell(page, dates.dayOff).click();
  await entryButton('Cancel leave').click();
  await expect(entry).toBeHidden();
  await expect(memberCell(page, dates.dayOff)).toHaveCSS(
    'background-color',
    'rgb(191, 191, 191)',
  );
  await addAbsence(dates.dayOff, 'AL', false);
  await expect(memberCell(page, dates.dayOff)).toHaveCSS(
    'background-color',
    'rgb(192, 0, 0)',
  );
  await memberCell(page, dates.dayOff).click();
  await expect(entryButton('Edit Annual leave · Full day')).toBeVisible();
  await entryButton('Edit Annual leave · Full day · Cancelled').click();
  await expect(entryButton('Reactivate')).toBeVisible();
  await expect(entry.getByLabel('Date', { exact: true })).toBeDisabled();
  await expect(
    entry.getByRole('combobox', { name: 'Type', exact: true }),
  ).toBeDisabled();
  await expect(
    entry.getByRole('radio', { name: 'Full day', exact: true }),
  ).toBeDisabled();
  await expect(
    entry.getByRole('radio', { name: 'Planned', exact: true }),
  ).toBeDisabled();
  await entry.getByLabel(/Note/).fill('Moved and cancelled');
  await entryButton('Save').click();
  await expect(entry).toBeHidden();
  await expect(memberCell(page, dates.dayOff)).toHaveAttribute(
    'title',
    /Moved and cancelled/,
  );
  await addAbsence(dates.remote, 'WFH');
  await addAbsence(dates.trip, 'BT');
  await expect(memberCell(page, dates.trip)).toHaveAttribute(
    'data-marker',
    'planned',
  );
  await hoursView(page).click();
  await expect(memberValue(page, dates.weekend)).toBeEmpty();
  for (const date of [dates.remote, dates.trip])
    await expect(memberValue(page, date)).toHaveText('4');
  await page.getByRole('radio', { name: 'Days off' }).click();

  for (const date of [dates.next, dates.weekend, dates.dayOff]) {
    await openAdd(date);
    await expect(entryButton('Overtime')).toHaveCSS('font-size', '13px');
    await entryButton('Overtime').click();
    await expect(
      entry.getByRole('spinbutton', { name: 'Hours', exact: true }),
    ).toHaveValue('1.50');
    await entryButton('Add overtime').click();
    await expect(entry).toBeHidden();
    await expect(memberCell(page, date)).toContainText('+1.5');
    if (date !== dates.dayOff) {
      await expect(memberCell(page, date)).toHaveCSS(
        'background-color',
        'rgb(255, 144, 144)',
      );
      await expect(memberCell(page, date)).toHaveCSS('color', 'rgb(0, 0, 0)');
    }
  }
  await expect(
    page.getByText('Overtime overlaps a full-day absence.'),
  ).toBeVisible();

  const ceremony = page.getByRole('dialog', { name: 'Add ceremony' });
  await addIn(page, 'Scrum ceremonies').click();
  await expect(ceremony).toHaveCSS('width', '500px');
  await expect(ceremony.getByText(/^Sprint /)).toBeVisible();
  await ceremony.getByLabel('Name', { exact: true }).fill('Daily stand-up');
  await ceremony.getByLabel('Daily stand-up', { exact: true }).check();
  await ceremony.getByLabel('Duration', { exact: true }).fill('0.25');
  await ceremony
    .getByRole('button', { name: 'Add ceremony', exact: true })
    .click();
  await expect(card(page, 'Scrum ceremonies')).toContainText('Daily stand-up');
  await expect(ceremony).toBeHidden();
  await addIn(page, 'Scrum ceremonies').click();
  await ceremony.getByLabel('Name', { exact: true }).fill('Backlog refinement');
  await ceremony
    .getByRole('combobox', { name: 'Date', exact: true })
    .selectOption(dates.planning);
  await ceremony.getByLabel('Duration', { exact: true }).fill('2');
  await ceremony
    .getByRole('button', { name: 'Add ceremony', exact: true })
    .click();
  await expect(dateHeader(page, dates.planning)).toHaveCSS(
    'background-color',
    'rgb(248, 203, 173)',
  );
  await expect(card(page, 'Scrum ceremonies')).toContainText(
    'Backlog refinement',
  );
  await card(page, 'Scrum ceremonies')
    .getByRole('button', { name: 'Edit Backlog refinement' })
    .click();
  const editCeremony = page.getByRole('dialog', { name: 'Edit ceremony' });
  await expect(
    editCeremony.getByRole('button', { name: 'Delete', exact: true }),
  ).toBeVisible();
  await expect(
    editCeremony.getByRole('button', { name: 'Save', exact: true }),
  ).toBeVisible();
  await expect(
    editCeremony.getByLabel('Duration', { exact: true }),
  ).toHaveValue('2.00');
  await editCeremony
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();

  const meeting = page.getByRole('dialog', { name: 'Add meeting' });
  for (const [name, date, wholeTeam] of [
    ['Architecture sync', dates.next, true],
    ['Design sync', dates.planning, false],
  ] as const) {
    await addIn(page, 'Meetings').click();
    await meeting.getByLabel('Title', { exact: true }).fill(name);
    await meeting
      .getByRole('combobox', { name: 'Date', exact: true })
      .selectOption(date);
    await meeting.getByLabel('Duration', { exact: true }).fill('0.5');
    await meeting
      .getByRole('radio', { name: wholeTeam ? 'Whole team' : 'Pick people' })
      .check();
    if (!wholeTeam) {
      const attendee = meeting.getByRole('button', {
        name: 'Ana Bautista',
        exact: true,
      });
      await expect(attendee).toHaveAttribute('aria-pressed', 'false');
      await attendee.click();
      await expect(attendee).toHaveAttribute('aria-pressed', 'true');
    }
    await meeting
      .getByRole('button', { name: 'Add meeting', exact: true })
      .click();
    await expect(card(page, 'Meetings')).toContainText(name);
  }
  await expect(dateHeader(page, dates.next)).toHaveAttribute('data-tone', '');
  await expect(dateHeader(page, dates.next)).toHaveAttribute(
    'title',
    /Architecture sync/,
  );

  await dateHeader(page, dates.planning).click();
  const milestone = page.getByRole('dialog', {
    name: /^(Add milestone|Milestones)$/,
  });
  await milestone
    .getByLabel('Name', { exact: true })
    .fill('Release code freeze');
  await milestone
    .getByRole('button', { name: 'Add milestone', exact: true })
    .click();
  await milestone.getByLabel('New milestone name').fill('Release candidate');
  await milestone.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(
    milestone.getByLabel('Milestone name', { exact: true }),
  ).toHaveCount(2);
  const freeze = milestone.locator('form').filter({
    has: page.getByRole('button', {
      name: 'Delete milestone Release code freeze',
      exact: true,
    }),
  });
  await freeze.getByLabel('Milestone name').fill('Final code freeze');
  await freeze.getByLabel('Milestone name').press('Tab');
  await expect(
    milestone.getByRole('button', {
      name: 'Delete milestone Final code freeze',
    }),
  ).toBeVisible();
  await milestone.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dateHeader(page, dates.planning)).toHaveCSS(
    'background-color',
    'rgb(208, 0, 0)',
  );
  const milestoneTable = card(page, 'Milestones in this sprint');
  await expect(milestoneTable).toContainText('Final code freeze');
  await milestoneTable
    .getByRole('button', {
      name: 'Remove milestone Release candidate',
      exact: true,
    })
    .click();
  await expect(milestoneTable).not.toContainText('Release candidate');
  await addIn(page, 'Milestones in this sprint').click();
  await milestone
    .getByRole('combobox', { name: 'Date', exact: true })
    .selectOption(dates.last);
  await milestone.getByLabel('Name', { exact: true }).fill('Release ready');
  await milestone.getByRole('button', { name: 'Add milestone' }).click();
  await milestone.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(milestoneTable).toContainText('Release ready');

  const { categories } = await calendar.send<{
    categories: { id: string; name: string }[];
  }>('categories/sample', { trainId: (await calendar.read()).team.trainId });
  const categoryId = categories.find(({ name }) => name === 'General work')!.id;
  const putOverhead = (memberId: string, deductedHours: number) =>
    calendar.send(
      'capacity/overhead-deductions',
      {
        teamId: calendar.teamId,
        memberId,
        iterationId: first!.id,
        categoryId,
        deductedHours,
      },
      'PUT',
    );
  await putOverhead(calendar.ana, 8);
  await page.reload();
  await hoursView(page).click();
  await expect(memberValue(page, dates.planning)).toHaveText('4');
  await expect(memberValue(page, dates.planning, 'Ken Tan')).toHaveText('8');
  await expect(memberValue(page, dates.weekend)).toHaveText('1.5');
  const row = (name: string) =>
    sprintCalendar(page).getByRole('row', {
      name: new RegExp(`^${name}(?: |$)`),
    });
  const totals = (name: string) => row(name).locator('td[data-value]');
  for (const [name, role] of [
    ['Sofia Lim', 'SM'],
    ['Paul Ong', 'PO'],
  ]) {
    await expect(row(name!)).toContainText(role!);
    await expect(memberValue(page, dates.planning, name)).toHaveText('—');
    await expect(row(name!).getByRole('cell').last()).toHaveText('—');
  }
  const headers = sprintCalendar(page).getByRole('columnheader');
  await expect(headers.nth(-3)).toHaveText('Dev');
  await expect(headers.nth(-2)).toHaveText('vs PI');
  await expect(headers.last()).toHaveText('vs Sprint');
  await expect(row('Ana Bautista').getByRole('cell').nth(-2)).toHaveText('—');
  await expect(row('Ana Bautista').getByRole('cell').last()).toHaveText('—');
  const stored = () =>
    requestJson<TeamPiCapacityView>(
      request,
      `capacity?${new URLSearchParams({ teamId: calendar.teamId, piId: calendar.piId })}`,
    );
  const capacity = await stored();
  const anaCapacity = capacity.members.find(
    ({ memberId }) => memberId === calendar.ana,
  )!.cells[0]!;
  const kenCapacity = capacity.members.find(
    ({ memberId }) => memberId === calendar.ken,
  )!.cells[0]!;
  expect(anaCapacity.overheadMinutes).toBe(480);
  await expect(totals('Ana Bautista')).toHaveAttribute('title', /8 h/);
  await expect(totals('Team')).toHaveAttribute('title', /8 h/);
  await expect(totals('Ana Bautista')).toHaveAttribute(
    'data-value',
    String(anaCapacity.devHours),
  );
  await expect(totals('Team')).toHaveAttribute(
    'data-value',
    String(capacity.iterations[0]!.teamDevHours),
  );
  expect(capacity.iterations[0]!.teamDevHours).toBe(
    anaCapacity.devHours + kenCapacity.devHours,
  );

  await putOverhead(calendar.ken, 200);
  await calendar.send('calendar/meetings', {
    teamId: calendar.teamId,
    date: dates.first,
    name: 'Ana workshop',
    durationMinutes: 360,
    wholeTeam: false,
    attendeeMemberIds: [calendar.ana],
  });
  await page.reload();
  await hoursView(page).click();
  await expect(
    row('Ana Bautista').getByLabel(
      'Events exceed available capacity on a day',
      { exact: true },
    ),
  ).toHaveCount(0);
  await expect(
    row('Ken Tan').getByLabel('Overhead deductions exceed available capacity', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    row('Ken Tan').getByLabel('Events exceed available Sprint capacity', {
      exact: true,
    }),
  ).toHaveCount(0);
  await capacityLink.click();
  await expect(page).toHaveURL(/\/capacity$/);
  const capacityTable = page.getByRole('region', {
    name: 'Member capacity table',
  });
  const anaBreakdown = capacityTable.getByRole('button', {
    name: `Inspect Ana Bautista capacity for ${first!.name}`,
  });
  const kenBreakdown = capacityTable.getByRole('button', {
    name: `Inspect Ken Tan capacity for ${first!.name}`,
  });
  await expect(
    capacityTable.locator('[data-warning="events_exceed_day"]'),
  ).toHaveCount(0);
  await expect(
    capacityTable.locator('[data-warning="events_exceed_sprint"]'),
  ).toHaveCount(0);
  await expect(
    capacityTable.locator('[data-warning="over_deducted"]').first(),
  ).toBeVisible();
  await anaBreakdown.click();
  const breakdown = page.getByRole('dialog', { name: /breakdown/i });
  await expect(breakdown).toContainText('Ceremonies & meetings');
  await expect(breakdown).toContainText('Planned overtime');
  await expect(breakdown).toContainText('4.5 hours');
  await expect(breakdown).toContainText(
    'max(0, (Days − Leaves) × FTE − Overhead) + Planned OT = Dev',
  );
  await expect(breakdown).not.toContainText('Events exceed daily capacity');
  await page.keyboard.press('Escape');
  await kenBreakdown.click();
  await expect(breakdown).toContainText('Over-deducted');
  await expect(breakdown).not.toContainText('Events exceed Sprint capacity');
  await page.keyboard.press('Escape');
  await page.reload();
  await anaBreakdown.click();
  await expect(breakdown).toContainText('4.5 hours');

  await calendar.send(
    `organization/teams/${calendar.offsetTeamId}`,
    { recordStatus: 'archived' },
    'PATCH',
  );
  await calendar.send(
    `organization/pis/${calendar.nextPiId}`,
    { recordStatus: 'archived' },
    'PATCH',
  );
  await page.goto(
    `/calendar?${calendar.query(nextPiSprint!.id, calendar.offsetTeamId, calendar.nextPiId)}`,
  );
  await expect(
    page.getByText(
      /Viewing archived Offset team · Next calendar PI \(read-only\)/,
    ),
  ).toBeVisible();
  await expect(sprintCalendar(page).getByRole('button')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: '+ Add', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Return to active selection' })
    .click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(memberCell(page, dates.first)).toBeVisible();
  await page.goto(`/calendar?${calendar.query(crypto.randomUUID())}`);
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(
    page.getByText(/calendar link could not be opened/i),
  ).toBeVisible();
  await expect(memberCell(page, dates.first)).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await expect(
    page.getByText(/calendar link could not be opened/i),
  ).toBeHidden();

  const trainId = (await calendar.read()).team.trainId;
  await page.goto('/settings/organization/iterations');
  const cadence = page.getByRole('region', { name: 'Iterations', exact: true });
  await cadence
    .getByRole('combobox', { name: 'ART', exact: true })
    .selectOption(trainId);
  const expandAll = cadence.getByRole('button', { name: 'Expand all' });
  const sprint = cadence.getByRole('group', { name: first!.name, exact: true });
  await expandAll.click();
  const sprintActions = sprint.locator('summary');
  const deleteSprint = sprint.getByRole('button', {
    name: 'Delete Sprint',
    exact: true,
  });
  await sprintActions.click();
  await expect(deleteSprint).toBeDisabled();
  await expect(deleteSprint).toHaveAccessibleDescription(
    'Has planned work; archive instead',
  );
  await expect(deleteSprint).toHaveCSS('cursor', 'not-allowed');
  const reason = deleteSprint.locator('small');
  expect(
    await reason.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getClientRects().length;
    }),
  ).toBe(1);
  await cadence.getByText('Name', { exact: true }).click();
  await expect(deleteSprint).toBeHidden();
  await sprintActions.click();
  await page.keyboard.press('Escape');
  await expect(deleteSprint).toBeHidden();
  await expect(sprintActions).toBeFocused();
  const emptySprint = cadence.getByRole('group', {
    name: calendar.iterations[1]!.name,
    exact: true,
  });
  await emptySprint.locator('summary').click();
  await expect(
    emptySprint.getByRole('button', { name: 'Delete Sprint', exact: true }),
  ).toBeEnabled();
});

test('Manage holidays shows the annual Location grid without ART options', async ({
  page,
  calendar,
  request,
}) => {
  test.setTimeout(90_000);
  const { year, month } = await createHolidayMonthPis(
    request,
    (await calendar.read()).team.trainId,
  );
  await page.goto(`/calendar?${calendar.query()}`);
  await expect(memberCell(page, dates.first)).toBeVisible();
  await page.getByRole('link', { name: /Manage holidays/ }).click();
  const grid = page.getByRole('table', { name: `${year} holiday calendar` });
  for (const name of ['Philippines', 'Singapore', 'Western Australia']) {
    await expect(grid.getByRole('columnheader', { name })).toBeVisible();
  }
  await expect(
    grid.getByRole('rowheader', { name: month, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'ART', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Holiday calendar options', { exact: true }),
  ).toHaveCount(0);
});

test('Holidays preserve company records, manual overrides and suppressions through refresh', async ({
  page,
  calendar,
  request,
}) => {
  test.setTimeout(90_000);
  const defaultYear = new Date().getUTCFullYear();
  const year = defaultYear + 1;
  const annual = () =>
    requestJson<AnnualHolidays>(request, `calendar/holidays?year=${year}`);
  const before = (await annual()).holidays.filter(
    ({ locationId, source }) =>
      locationId === calendar.ph && source === 'library',
  );
  const override = before.find(({ date }) => date === `${year}-01-01`)!;
  const suppress = before.find(({ date }) => date === `${year}-12-25`)!;
  expect(override).toBeDefined();
  expect(suppress).toBeDefined();
  const overrideKey = `${override.date}|${override.name.trim().toLowerCase()}`;
  const suppressionKey = `${suppress.date}|${suppress.name.trim().toLowerCase()}`;
  const companyName = 'Calendar workflow company day';
  const overrideName = 'Calendar workflow observed New Year';
  const previousYear = page.getByRole('button', { name: 'Previous year' });
  const nextYear = page.getByRole('button', { name: 'Next year' });
  async function selectNextYear() {
    await nextYear.click();
    await expect(
      page.getByRole('table', { name: `${year} holiday calendar` }),
    ).toBeVisible();
  }
  function holidayButton(name: string) {
    const label = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return page.getByRole('button', {
      name: new RegExp(`^Edit \\d+ ${label}(?: \\(est\\.\\))? \\w{3} in PH$`),
    });
  }
  try {
    await page.goto(`/calendar?${calendar.query()}`);
    await page.getByRole('link', { name: /Manage holidays/ }).click();
    await expect(
      page.getByRole('heading', { name: 'Locations and holidays' }),
    ).toBeVisible();
    await selectNextYear();
    await previousYear.click();
    await expect(
      page.getByRole('table', { name: `${defaultYear} holiday calendar` }),
    ).toBeVisible();
    await selectNextYear();

    const philippines = page.getByRole('columnheader', { name: 'Philippines' });
    const registry = await requestJson<{ id: string; holidayCount: number }[]>(
      request,
      `organization/locations?year=${year}`,
    );
    const initialCount = registry.find(
      ({ id }) => id === calendar.ph,
    )!.holidayCount;
    const holidayCount = (count: number) =>
      philippines.getByTitle(`${count} holidays total`, { exact: true });
    await expect(holidayCount(initialCount)).toBeVisible();
    await page
      .getByRole('button', { name: 'Company holiday', exact: true })
      .click();
    const add = page.getByRole('dialog', { name: 'Company holiday' });
    await add.getByLabel('Location').selectOption(calendar.ph);
    await add.getByLabel('Name', { exact: true }).fill(companyName);
    await add.getByLabel('Date', { exact: true }).fill(`${year}-02-16`);
    await add.getByRole('button', { name: 'Add holiday' }).click();
    await expect(holidayButton(companyName)).toBeVisible();
    await expect(holidayCount(initialCount + 1)).toBeVisible();

    const edit = page.getByRole('dialog', { name: 'Edit holiday' });
    await holidayButton(override.name).click();
    await edit.getByLabel('Name', { exact: true }).fill(overrideName);
    await edit.getByLabel('Date', { exact: true }).fill(`${year}-01-19`);
    await edit.getByRole('button', { name: 'Save holiday' }).click();
    await expect(holidayButton(overrideName)).toBeVisible();
    await expect(holidayButton(override.name)).toHaveCount(0);

    await holidayButton(suppress.name).click();
    await edit
      .getByRole('button', { name: 'Remove holiday', exact: true })
      .click();
    await edit
      .getByRole('button', { name: 'Confirm removal', exact: true })
      .click();
    await expect(holidayButton(suppress.name)).toHaveCount(0);
    await expect(holidayCount(initialCount)).toBeVisible();
    await page
      .getByRole('button', {
        name: 'Refresh',
        exact: true,
      })
      .click();
    await page
      .getByRole('dialog', { name: 'Refresh all holidays?' })
      .getByRole('button', { name: 'Refresh', exact: true })
      .click();
    await expect(page.getByText(/public calendars refreshed/)).toBeVisible();
    await expect(holidayButton(overrideName)).toHaveCount(1);
    await expect(holidayButton(companyName)).toHaveCount(1);
    await expect(holidayButton(override.name)).toHaveCount(0);
    await expect(holidayButton(suppress.name)).toHaveCount(0);
    const refreshed = await annual();
    expect(
      refreshed.holidays.filter(
        ({ name, locationId }) =>
          locationId === calendar.ph &&
          [companyName, overrideName, override.name, suppress.name].includes(
            name,
          ),
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: companyName, source: 'company' }),
        expect.objectContaining({
          name: overrideName,
          source: 'manual',
          overridesLibraryKey: overrideKey,
        }),
      ]),
    );
    expect(
      refreshed.suppressions.filter(
        ({ librarySourceKey, locationId }) =>
          locationId === calendar.ph && librarySourceKey === suppressionKey,
      ),
    ).toHaveLength(1);
    const restore = page.getByRole('button', {
      name: `Restore ${suppress.name} in PH`,
      exact: true,
    });
    await expect(restore).toBeVisible();
    await restore.click();
    await expect(holidayButton(suppress.name)).toHaveCount(1);
    await expect(restore).toHaveCount(0);
  } finally {
    const remaining = await annual();
    for (const holiday of remaining.holidays.filter(
      ({ name, locationId }) =>
        locationId === calendar.ph &&
        [companyName, overrideName].includes(name),
    )) {
      const response = await request.delete(
        `/api/calendar/holidays/${holiday.id}`,
      );
      expect(response.ok(), await response.text()).toBe(true);
    }
    for (const suppression of remaining.suppressions.filter(
      ({ librarySourceKey, locationId }) =>
        locationId === calendar.ph && librarySourceKey === suppressionKey,
    )) {
      const response = await request.delete(
        `/api/calendar/holidays/suppressions/${suppression.id}`,
      );
      expect(response.ok(), await response.text()).toBe(true);
    }
  }
});

test('Sprint Holidays skips weekend holidays and shows zero loss without a minus sign', async ({
  page,
  calendar,
  request,
}) => {
  const holidayIds: string[] = [];
  try {
    for (const [date, name, portion] of [
      [dates.weekend, 'Weekend company holiday', 'full'],
      [dates.holiday, 'Full-day company holiday', 'full'],
      [dates.holiday, 'Secondary half-day holiday', 'half'],
    ] as const) {
      const { holiday } = await calendar.send<{ holiday: { id: string } }>(
        'calendar/holidays',
        {
          locationId: calendar.sg,
          date,
          name,
          portion,
          source: 'company',
          confirmed: true,
        },
      );
      holidayIds.push(holiday.id);
    }
    await page.goto(`/calendar?${calendar.query()}`);
    const holidays = card(page, 'Holidays in this sprint');
    await expect(
      holidays.getByRole('row', { name: /Full-day company holiday/ }),
    ).toBeVisible();
    await expect(
      holidays.getByRole('row', { name: /Weekend company holiday/ }),
    ).toHaveCount(0);
    await expect(
      holidays
        .getByRole('row', { name: /Secondary half-day holiday/ })
        .getByRole('cell')
        .last(),
    ).toHaveText('0');
  } finally {
    for (const id of holidayIds) {
      const response = await request.delete(`/api/calendar/holidays/${id}`);
      expect(response.ok(), await response.text()).toBe(true);
    }
  }
});

test('Accessibility covers populated calendar, entry and milestone dialogs, and annual holidays', async ({
  page,
  calendar,
  request,
}, info) => {
  test.setTimeout(180_000);
  const holiday = await populateCalendar(calendar);
  try {
    await calendar.send('calendar/meetings', {
      teamId: calendar.teamId,
      date: dates.remote,
      name: 'Meeting exceeds daily capacity',
      durationMinutes: 600,
      wholeTeam: false,
      attendeeMemberIds: [calendar.ken],
    });
    for (const [code, date, planned] of [
      ['SL', dates.first, false],
      ['HD', dates.next, false],
      ['HD', dates.trip, true],
    ] as const) {
      await calendar.send('calendar/absences', {
        memberId: calendar.ana,
        absenceTypeId: calendar.absenceTypeId(code),
        date,
        portion: 'full',
        planned,
      });
    }
    for (const width of [1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/calendar?${calendar.query()}`);
      // The deep link renders data before the router replaces the URL and page metadata.
      await expect(page).toHaveURL(/\/calendar$/);
      await expect(page).toHaveTitle('Team calendar · Azusa');
      const milestoneDate = dateHeader(page, dates.planning);
      await expect(milestoneDate).toHaveCSS(
        'background-color',
        'rgb(208, 0, 0)',
      );
      for (const date of [dates.first, dates.next]) {
        await expect(memberCell(page, date)).toHaveCSS('color', 'rgb(0, 0, 0)');
      }
      await inspectAxe(page, `${width}px Days off with milestones`);
      await hoursView(page).click();
      await expect(
        sprintCalendar(page).getByRole('columnheader', {
          name: 'Dev',
          exact: true,
        }),
      ).toBeVisible();
      const eventCell = memberCell(page, dates.remote, 'Ken Tan');
      await expect(eventCell.locator('sup')).toHaveCount(0);
      await inspectAxe(page, `${width}px Dev hours with a calendar event`);
      await page.getByRole('radio', { name: 'Days off' }).click();
      await memberCell(page, dates.dayOff).click();
      await expect(
        page.getByRole('dialog', { name: 'Edit entry' }),
      ).toBeVisible();
      if (width === 1440)
        await page.screenshot({
          path: info.outputPath('calendar-entry-1440.png'),
        });
      await inspectAxe(page, `${width}px populated Calendar entry`);
      await page.keyboard.press('Escape');
      await milestoneDate.click();
      await expect(
        page.getByRole('dialog', { name: 'Milestones' }),
      ).toBeVisible();
      const dialogBox = await page
        .getByRole('dialog', { name: 'Milestones' })
        .boundingBox();
      expect(dialogBox!.x + dialogBox!.width / 2).toBeCloseTo(width / 2, 0);
      expect(dialogBox!.y + dialogBox!.height / 2).toBeCloseTo(
        page.viewportSize()!.height / 2,
        0,
      );
      if (width === 1440)
        await page.screenshot({
          path: info.outputPath('calendar-milestones-1440.png'),
        });
      await inspectAxe(page, `${width}px populated Milestones dialog`);
      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: /Manage holidays/ }).click();
      await expect(page).toHaveTitle('Settings · Azusa');
      await expect(
        page.getByRole('table', { name: /\d{4} holiday calendar/ }),
      ).toBeVisible();
      await inspectAxe(page, `${width}px annual holidays`);
    }
  } finally {
    const response = await request.delete(
      `/api/calendar/holidays/${holiday.id}`,
    );
    expect(response.ok(), await response.text()).toBe(true);
  }
});
