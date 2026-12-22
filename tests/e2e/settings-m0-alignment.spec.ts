import AxeBuilder from '@axe-core/playwright';
import {
  expect as baseExpect,
  test as base,
  type Page,
} from '@playwright/test';
import type { TeamPiAllocationView } from '../../src/domain/categories/rules';
import {
  calendarDates as dates,
  calendarTest as test,
  requestJson,
  warmCalendarMutationRoutes,
} from '../support/calendar-browser-fixture';
import { historicalCapacity as history } from '../support/capacity-browser-fixture';

// The Settings and Calendar checks wait for database-backed route content.
const expect = baseExpect.configure({ timeout: 15_000 });

test.beforeAll(async ({ request }) => {
  await warmCalendarMutationRoutes(request);
});

const settings = '/settings/team/planning-and-capacity';
const entryDialog = (page: Page) =>
  page.getByRole('dialog', { name: /^(Add entry|Edit entry|Day entries)$/ });
const cell = (page: Page, date: string, name = 'Ana Bautista') =>
  page.getByRole('button', { name: name + ' · ' + date });

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map(({ target }) => target),
    })),
  ).toEqual([]);
}

test('F020 multi-day leave is atomic and the Calendar preserves history and public notes', async ({
  page,
  calendar,
  request,
}) => {
  test.setTimeout(120_000);
  const { holiday } = await calendar.send<{ holiday: { id: string } }>(
    'calendar/holidays',
    {
      locationId: calendar.ph,
      date: dates.holiday,
      name: 'F020 test company holiday',
      source: 'company',
      portion: 'full',
      confirmed: true,
    },
  );
  try {
    await calendar.send(
      'settings/team-defaults',
      { teamId: calendar.teamId, dailyStandupMinutes: 30 },
      'PATCH',
    );
    const view = () => page.goto('/calendar?' + calendar.query());
    const absences = async () =>
      (await calendar.read()).members
        .find(({ memberId }) => memberId === calendar.ana)!
        .dailyCells.flatMap((item) => item.absences);
    await view();
    await cell(page, dates.trip).click();
    const entry = entryDialog(page);
    await entry.getByLabel('To', { exact: true }).fill('2037-03-04');
    await entry.getByRole('radio', { name: 'AM', exact: true }).check();
    await entry.getByLabel(/Note/).fill('Public handover note');
    await entry.getByRole('button', { name: 'Add day off' }).click();
    await expect(entry).toBeHidden();
    expect(
      (await absences()).map(({ date, portion }) => [date, portion]),
    ).toEqual([
      [dates.trip, 'am'],
      [dates.remote, 'am'],
      ['2037-03-04', 'am'],
    ]);
    await page.reload();
    await expect(cell(page, dates.trip)).toHaveCSS(
      'background-color',
      'rgb(255, 230, 153)',
    );
    await expect(cell(page, dates.trip)).toHaveAttribute(
      'title',
      /Public handover note/,
    );
    await cell(page, '2037-03-05').click();
    await entry.getByLabel('From', { exact: true }).fill('2037-03-04');
    await entry.getByLabel('To', { exact: true }).fill('2037-03-05');
    const rejected = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/calendar/absences') &&
        response.request().method() === 'POST',
    );
    await entry.getByRole('button', { name: 'Add day off' }).click();
    expect((await rejected).status()).toBe(409);
    await expect(entry.getByRole('alert')).toBeVisible();
    expect(await absences()).toHaveLength(3);
    await page.keyboard.press('Escape');

    await cell(page, dates.trip).click();
    await expect(entry.getByLabel('Date', { exact: true })).toHaveValue(
      dates.trip,
    );
    await expect(entry.getByLabel('From', { exact: true })).toHaveCount(0);
    await entry.getByRole('button', { name: 'Cancel leave' }).click();
    await expect(entry).toBeHidden();
    expect((await absences())[0]?.status).toBe('cancelled');
    await cell(page, dates.remote).click();
    await entry.getByRole('button', { name: 'Delete', exact: true }).click();
    await entry
      .getByRole('button', { name: 'Confirm delete', exact: true })
      .click();
    await expect(entry).toBeHidden();
    expect((await absences()).map(({ date }) => date)).toEqual([
      dates.trip,
      '2037-03-04',
    ]);

    await cell(page, dates.next).click();
    await entry.getByRole('button', { name: 'Overtime', exact: true }).click();
    await expect(entry.getByText('Planned', { exact: true })).toBeVisible();
    await entry.getByLabel('Hours', { exact: true }).fill('1.25');
    await entry.getByRole('button', { name: 'Add overtime' }).click();
    await expect(entry).toBeHidden();
    await page.reload();
    await expect(cell(page, dates.next)).toHaveAttribute(
      'title',
      /Planned overtime \+1\.25 h/,
    );
    const ceremony = page.getByRole('dialog', { name: 'Add ceremony' });
    await page
      .getByRole('region', { name: 'Scrum ceremonies' })
      .getByRole('button', { name: '+ Add', exact: true })
      .click();
    await ceremony.getByRole('checkbox', { name: 'Daily stand-up' }).check();
    await expect(ceremony.getByLabel('Duration')).toHaveValue('0.50');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: /Manage holidays/ }).click();
    await expect(page).toHaveURL(
      '/settings/organization/locations-and-holidays',
    );
  } finally {
    const response = await request.delete(
      '/api/calendar/holidays/' + holiday.id,
    );
    expect(response.ok(), await response.text()).toBe(true);
  }
});

base(
  'F020 past planned overtime remains independently editable and review dismissal persists',
  async ({ page, request }) => {
    test.setTimeout(90_000);
    const external: string[] = [];
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (new URL(url).origin === 'http://127.0.0.1:3100')
        return route.continue();
      external.push(url);
      return route.abort();
    });
    const query = new URLSearchParams({
      teamId: history.teamId,
      piId: history.piId,
      iterationId: history.iterationId,
    });
    await requestJson(
      request,
      'organization/trains/' + history.trainId,
      { recordStatus: 'active' },
      'PATCH',
    );
    let actualId: string | undefined;
    try {
      await page.goto('/calendar?' + query);
      const day = cell(page, history.date, 'Historical Member');
      const entry = entryDialog(page);
      await day.click();
      await expect(entry.getByText(/under 1 hour/)).toBeVisible();
      await entry.getByRole('button', { name: 'View day entries' }).click();
      await entry.getByRole('button', { name: 'Add entry' }).click();
      await entry
        .getByRole('button', { name: 'Overtime', exact: true })
        .click();
      await expect(entry.getByText('Actual', { exact: true })).toBeVisible();
      await entry.getByLabel('Hours', { exact: true }).fill('2');
      const added = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/calendar/overtime') &&
          response.request().method() === 'PUT',
      );
      await entry.getByRole('button', { name: 'Add overtime' }).click();
      const savedActual = await added;
      expect(savedActual.ok()).toBe(true);
      actualId = (await savedActual.json()).overtime.id;
      await expect(entry).toBeHidden();
      await expect(day).toHaveAttribute('title', /Actual overtime \+2 h/);
      await day.click();
      await entry
        .getByRole('button', { name: /Edit Planned overtime/ })
        .click();
      await expect(entry.getByText('Planned', { exact: true })).toBeVisible();
      await entry.getByLabel(/Note/).fill('Kept legacy duration');
      const saved = page.waitForResponse(
        (response) =>
          response
            .url()
            .endsWith('/api/calendar/overtime/' + history.overtimeId) &&
          response.request().method() === 'PATCH',
      );
      await entry.getByRole('button', { name: 'Save', exact: true }).click();
      expect((await saved).request().postDataJSON()).toEqual({
        note: 'Kept legacy duration',
      });
      await expect(entry).toBeHidden();
      await page.reload();
      await day.click();
      await expect(
        entry.getByText('Kept legacy duration', { exact: true }),
      ).toBeVisible();
      await expect(
        entry.getByText('Actual overtime · 2 h', { exact: true }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: 'Capacity planner' }).click();
      const review = page
        .getByRole('status')
        .filter({ hasText: 'Review General Work' });
      await expect(review).toBeVisible();
      await review.getByRole('button', { name: 'Reviewed' }).click();
      await expect(review).toHaveCount(0);
      expect(external).toEqual([]);
      await page.reload();
      await expect(
        page.getByRole('article', { name: 'Normalized velocity' }),
      ).toBeVisible();
      await expect(review).toHaveCount(0);
    } finally {
      if (actualId) {
        const cleanup = await request.delete(
          '/api/calendar/overtime/' + actualId,
        );
        expect(cleanup.ok(), await cleanup.text()).toBe(true);
      }
      await requestJson(
        request,
        'organization/trains/' + history.trainId,
        { recordStatus: 'archived' },
        'PATCH',
      );
    }
  },
);

test('F020 Team defaults preserve existing allocations and Capacity saves or resets the PI', async ({
  page,
  calendar,
  request,
}) => {
  test.setTimeout(180_000);
  const { team } = await calendar.read();
  const { categories } = await calendar.send<{
    categories: { id: string; name: string }[];
  }>('categories/sample', { trainId: team.trainId });
  const allocation = (piId: string, teamId = team.id) =>
    requestJson<TeamPiAllocationView>(
      request,
      'categories/allocations?' + new URLSearchParams({ teamId, piId }),
    );
  const feature = 'Feature development';
  const debt = 'Technical debt';
  const defaults = [49, 20, 14, 10, 7];
  const { id: currentPi } = await calendar.send<{ id: string }>(
    'organization/pis',
    {
      trainId: team.trainId,
      name: 'F020 saved PI',
      startDate: '2037-05-11',
      endDate: '2037-05-22',
    },
  );
  const before = await allocation(currentPi);
  const otherBefore = await allocation(currentPi, calendar.offsetTeamId);
  expect(before.items.map(({ effectivePct }) => effectivePct)).toEqual(
    defaults,
  );
  await page.goto('/calendar?' + calendar.query());
  await expect(cell(page, dates.first)).toBeVisible();
  await page.goto(settings);
  const overrides = (name: string) =>
    page.getByLabel('Team override for ' + name);
  const save = page.getByRole('button', { name: 'Save Team defaults' });
  await overrides(feature).fill('44');
  await overrides(debt).fill('12');
  const group = page.getByRole('group', {
    name: 'Overhead deduction defaults',
  });
  const training = group.getByRole('spinbutton', { name: 'Training' });
  await training.fill('4');
  await group.getByRole('radio', { name: '% of available capacity' }).check();
  await training.fill('5');
  await save.click();
  await expect
    .poll(async () => (await calendar.read()).team.deductionMode)
    .toBe('percent');
  await page.goto(
    '/capacity?' +
      new URLSearchParams({ teamId: team.id, piId: calendar.piId }),
  );
  await page
    .getByRole('button', { name: 'Bulk overhead for General work' })
    .click();
  await expect(page.getByLabel('Training (%)')).toHaveValue('5');
  await page.goto(settings);
  await expect(training).toHaveValue('5');
  await group.getByRole('radio', { name: 'Fixed hours' }).check();
  await expect(training).toHaveValue('4');
  await save.click();
  await expect
    .poll(async () => (await calendar.read()).team.deductionMode)
    .toBe('fixed_hours');
  expect((await allocation(currentPi)).items).toEqual(before.items);
  await page.goto('/settings/organization/iterations');
  await page
    .getByRole('combobox', { name: 'ART', exact: true })
    .selectOption(team.trainId);
  await page.getByRole('button', { name: 'PI', exact: true }).click();
  const piForm = page.getByRole('dialog', { name: 'New PI' });
  await piForm.getByLabel('Name', { exact: true }).fill('F020 copied PI');
  await piForm.getByLabel('Start date').fill('2037-05-25');
  await piForm.getByLabel('End date').fill('2037-06-05');
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/organization/pis') &&
      response.request().method() === 'POST',
  );
  await piForm.getByRole('button', { name: 'Create PI', exact: true }).click();
  const createdPi = await created;
  expect(createdPi.ok(), await createdPi.text()).toBe(true);
  const { id: nextPi } = await createdPi.json();
  const copied = await allocation(nextPi);
  expect(copied.items.find(({ name }) => name === feature)?.effectivePct).toBe(
    44,
  );
  expect(copied.items.find(({ name }) => name === debt)?.effectivePct).toBe(12);

  const capacity = (piId = currentPi) =>
    page.goto('/capacity?' + new URLSearchParams({ teamId: team.id, piId }));
  const open = () =>
    page
      .getByRole('button', {
        name: `Adjust ${feature} allocation`,
        exact: false,
      })
      .click();
  const matrix = page.getByRole('form', { name: 'Edit PI allocation' });
  await capacity();
  await open();
  const savePi = matrix.getByRole('button', { name: 'Save PI allocation' });
  await matrix.getByRole('spinbutton', { name: feature }).fill('56');
  await expect(savePi).toBeDisabled();
  await matrix.getByRole('spinbutton', { name: debt }).fill('0');
  await savePi.click();
  await expect(matrix).toBeHidden();
  await page.reload();
  await open();
  await expect(matrix.getByRole('spinbutton', { name: debt })).toHaveValue('0');
  expect((await allocation(currentPi, calendar.offsetTeamId)).items).toEqual(
    otherBefore.items,
  );
  expect((await allocation(nextPi)).items).toEqual(copied.items);
  await matrix.getByRole('button', { name: 'Reset to Team defaults' }).click();
  await expect(matrix).toBeHidden();
  expect(
    (await allocation(currentPi)).items.map(({ effectivePct }) => effectivePct),
  ).toEqual(copied.items.map(({ effectivePct }) => effectivePct));

  const remove = categories.find(({ name }) => name === debt)!;
  await page.goto('/settings/art/work-categories');
  await page.getByLabel('ART', { exact: true }).selectOption(team.trainId);
  const category = page.getByRole('group', { name: debt, exact: true });
  await category.getByRole('button', { name: `Actions for ${debt}` }).click();
  await category
    .getByRole('menuitem', { name: 'Archive', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: `Archive ${debt}?` })
    .getByRole('button', { name: 'Archive', exact: true })
    .click();
  await expect(category).toHaveCount(0);
  await page.getByLabel('Show archived', { exact: true }).check();
  await expect(category).toContainText('Archived');
  await category.locator('summary').click();
  await category.getByRole('button', { name: 'Delete', exact: true }).click();
  const deletion = page.getByRole('dialog', { name: 'Delete ' + debt });
  await deletion
    .getByRole('button', { name: 'Confirm delete', exact: true })
    .click();
  await expect(deletion).toContainText('Team allocation defaults');
  await expect(deletion).toContainText('F020 saved PI');
  await deletion
    .getByRole('button', { name: 'Delete and discard configuration' })
    .click();
  await expect(deletion).toBeHidden();
  expect(
    (await allocation(currentPi)).items.some(
      ({ categoryId }) => categoryId === remove.id,
    ),
  ).toBe(false);
  await capacity();
  await expect(
    page.getByRole('status').filter({ hasText: 'Drift warning' }),
  ).toBeVisible();

  const deleteConfiguration = async (name: string, impact: string) => {
    const record = page.getByRole('group', { name, exact: true });
    await record.locator('summary').click();
    await record.getByRole('button', { name: 'Delete', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete ' + name });
    await dialog
      .getByRole('button', { name: 'Confirm delete', exact: true })
      .click();
    await expect(dialog).toContainText(impact);
    await dialog
      .getByRole('button', { name: 'Delete and discard configuration' })
      .click();
    await expect(dialog).toBeHidden();
    await expect(record).toHaveCount(0);
  };
  await page.goto('/settings/organization/iterations');
  await page
    .getByRole('combobox', { name: 'ART', exact: true })
    .selectOption(team.trainId);
  const copiedPi = page.getByRole('group', {
    name: 'F020 copied PI',
    exact: true,
  });
  await copiedPi.locator('summary').click();
  await copiedPi.getByRole('button', { name: 'Archive', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Archive F020 copied PI?' })
    .getByRole('button', { name: 'Archive', exact: true })
    .click();
  await expect(copiedPi).toHaveCount(0);
  await page
    .getByRole('checkbox', { name: 'Show archived', exact: true })
    .check();
  await deleteConfiguration('F020 copied PI', 'Affected PI allocations');
  const disposableTeam = await calendar.send<{ id: string }>(
    'organization/teams',
    {
      trainId: team.trainId,
      name: 'F020 disposable Team',
    },
  );
  const teamRoute = `/api/organization/teams/${disposableTeam.id}`;
  const deletionConflict = await request.delete(teamRoute);
  expect(deletionConflict.status()).toBe(409);
  expect(await deletionConflict.json()).toMatchObject({
    error: {
      code: 'CONFIRMATION_REQUIRED',
      details: [{ affectedPiAllocations: expect.any(Array) }],
    },
  });
  const deletedTeam = await request.delete(teamRoute + '?confirm=true');
  expect(deletedTeam.ok(), await deletedTeam.text()).toBe(true);

  await capacity(calendar.piId);
  await page
    .getByRole('button', { name: 'Bulk overhead for General work' })
    .click();
  await expect(page.getByLabel('Training (hours)')).toHaveValue('4');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '+ Day off', exact: true }).click();
  const entry = entryDialog(page);
  await expect(
    entry.getByRole('combobox', { name: 'Member', exact: true }),
  ).toBeVisible();
  await entry
    .getByRole('combobox', { name: 'Member', exact: true })
    .selectOption(calendar.ana);
  await entry.getByLabel('From', { exact: true }).fill(dates.next);
  await entry.getByLabel('To', { exact: true }).fill(dates.next);
  await entry.getByRole('button', { name: 'Add day off' }).click();
  await expect(entry).toBeHidden();
  expect(
    (await calendar.read()).members
      .find(({ memberId }) => memberId === calendar.ana)
      ?.dailyCells.find(({ date }) => date === dates.next)?.absences,
  ).toHaveLength(1);
});

test('F020 Settings shell, About, Backup and accessible profiles at three widths', async ({
  page,
  calendar,
  request,
}) => {
  test.setTimeout(150_000);
  const backupPath = '/settings/app/backup-and-data';
  // Warm the client navigation target after the earlier tests have finished.
  const backupPage = await request.get(backupPath);
  await expect(backupPage).toBeOK();

  const { team } = await calendar.read();
  await calendar.send('categories/sample', { trainId: team.trainId });
  await page.goto('/organization');
  await expect(page).toHaveURL('/settings/organization/arts-and-teams');
  const nav = page.getByRole('navigation', { name: 'Settings sections' });
  await expect(nav.getByRole('heading')).toHaveText([
    'Settings',
    'Organization',
    'ART settings',
    'Team settings',
    'App settings',
  ]);
  await expect(
    nav.getByRole('link', { name: 'Work item templates' }),
  ).toHaveAttribute('href', '/settings/team/work-item-templates');
  await expect(
    nav.getByRole('link', { name: 'Tags', exact: true }),
  ).toHaveAttribute('href', '/settings/app/tags');
  await expect(nav.locator('[aria-disabled=true]')).toHaveText([
    /Workflows/,
    /Flags and thresholds/,
    /Iteration board/,
  ]);
  await page.goto('/calendar/holidays', {
    waitUntil: 'domcontentloaded',
    timeout: 30_000,
  });
  await expect(page).toHaveURL('/settings/organization/locations-and-holidays');
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 950 });
    await page.goto('/settings/art/work-categories');
    await page.getByLabel('ART', { exact: true }).selectOption(team.trainId);
    await expect(
      page.getByRole('group', { name: 'Training', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Add Category' }).click();
    const editor = page.getByRole('dialog', { name: 'New category' });
    const palette = editor.getByRole('group', { name: /Colour/ });
    await expect(palette.getByRole('button')).toHaveCount(10);
    await expect(palette.getByRole('button').last()).toHaveCSS(
      'border-radius',
      '8px',
    );
    await expect(editor.getByLabel('Custom colour')).toHaveAttribute(
      'type',
      'color',
    );
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Account menu/ }).click();
    const preferences = page.getByRole('menuitem', { name: 'Preferences' });
    await expect(preferences).toHaveAttribute('href', '/preferences');
    await expect(preferences).toBeEnabled();
    await page.getByRole('menuitem', { name: 'About', exact: true }).click();
    const about = page.getByRole('dialog', { name: 'About' });
    await expect(
      about.getByRole('button', { name: 'Copy database path' }),
    ).toBeVisible();
    await axe(page);
    await about.getByRole('link', { name: 'Backup and data' }).click();
    await expect(page).toHaveURL(backupPath);
    await expect(page.getByRole('region', { name: 'Database' })).toContainText(
      'Healthy',
    );
    await expect(
      page
        .getByRole('region', { name: 'Backups', exact: true })
        .getByRole('columnheader'),
    ).toHaveText(['Snapshot', 'Kind', 'Taken']);
    await expect(
      page.getByRole('region', { name: 'Back up or restore' }),
    ).toContainText('runbook');
    await axe(page);
  }
});
