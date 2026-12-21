import AxeBuilder from '@axe-core/playwright';
import {
  expect as baseExpect,
  test,
  type Locator,
  type Page,
} from '@playwright/test';

// Cold Next.js route compilation can delay responses in a full-suite run.
const expect = baseExpect.configure({ timeout: 15_000 });
test.use({ actionTimeout: 15_000 });

const destinations = {
  cadence: '/settings/organization/iterations',
  teams: '/settings/organization/arts-and-teams',
  locations: '/settings/organization/locations-and-holidays',
};
const section = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });
const action = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true });
const group = (scope: Page | Locator, name: string) =>
  scope.getByRole('group', { name, exact: true });
const profile = (page: Page) =>
  page.getByRole('button', { name: 'Account menu' });

async function newOrganizationRecord(scope: Locator, name: string) {
  await scope.locator('summary').filter({ hasText: '+ New' }).click();
  await action(scope, `New ${name}`).click();
}

async function chooseTeam(scope: Locator, team: string) {
  await action(scope, 'Collapse all').click();
  await group(scope, team)
    .getByRole('button', { name: new RegExp('^' + team) })
    .click();
}

async function runRecordAction(scope: Locator, name: string) {
  await scope.locator('summary').click();
  await action(scope, name).click();
  if (name === 'Archive' || name === 'Reactivate')
    await action(scope.page().getByRole('dialog'), name).click();
}

async function fillForm(
  page: Page,
  title: string,
  fields: Record<string, string>,
  submit = true,
) {
  const editor = page.getByRole('form', { name: title });
  for (const [label, value] of Object.entries(fields)) {
    if (label === 'Role' || label === 'Sprint start') {
      const option = editor
        .getByRole('group', { name: label, exact: true })
        .getByRole('radio', { name: value, exact: true });
      await option.locator('..').click();
      await expect(option).toBeChecked();
      continue;
    }
    const field = editor.getByLabel(label, { exact: true });
    if (await field.evaluate((element) => element.tagName === 'SELECT'))
      await field.selectOption({ label: value });
    else await field.fill(value);
  }
  if (submit) await editor.locator('button[type="submit"]').click();
  return editor;
}

async function save(page: Page, title: string, fields: Record<string, string>) {
  await expect(await fillForm(page, title, fields)).toHaveCount(0);
}

async function pick(scope: Page | Locator, label: string, value: string) {
  await scope.getByLabel(label, { exact: true }).selectOption({ label: value });
}

async function checkAxe(page: Page, scope: string) {
  const { violations } = await new AxeBuilder({ page })
    .include(scope)
    .analyze();
  expect(
    violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}

test('US1–US4 Organization management, persistence, shell and accessibility', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const suffix = crypto.randomUUID().slice(0, 6);
  const officeCode = `JP-${suffix.toUpperCase()}`;
  const draftArt = `Payments ${suffix}`;
  const paymentsArt = `Payments ART ${suffix}`;
  const spareArt = `Z Spare ART ${suffix}`;
  const mistakeArt = `Z Mistake ${suffix}`;
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const external: string[] = [];
  page.on('request', (request) => {
    if (
      request.url().startsWith('http') &&
      new URL(request.url()).origin !== 'http://127.0.0.1:3100'
    )
      external.push(request.url());
  });
  await page.clock.setFixedTime(new Date('2027-01-01T02:00:00Z'));
  await page.goto('/');
  await profile(page).click();
  const preferences = page.getByRole('menuitem', { name: 'Preferences' });
  await expect(preferences).toHaveAttribute('href', '/preferences');
  await expect(preferences).not.toHaveAttribute('aria-disabled');
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(page).toHaveURL(destinations.teams);
  await expect(
    page.getByRole('heading', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await page.goto('/organization');
  await expect(page).toHaveURL(destinations.teams);
  // Wait for the redirected page's client-side organization read before using the shell.
  const panel = section(page, 'ARTs and teams');
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Loading…')).toHaveCount(0);
  await expect(page.getByTestId('today-widget')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Context' })).toHaveCount(
    0,
  );
  await action(page, 'Open navigation').click();
  await expect(action(page, 'Open navigation')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(
    page
      .getByRole('navigation', { name: 'Primary navigation' })
      .locator('[aria-current]'),
  ).toHaveCount(0);
  await action(page, 'Search').click();
  await expect(page.getByRole('searchbox')).toHaveAttribute(
    'placeholder',
    'Search organization…',
  );
  await page.keyboard.press('Escape');
  await expect(action(page, 'Search')).toBeFocused();

  await page.goto('/calendar/holidays');
  await expect(page).toHaveURL(destinations.locations);
  const locations = section(page, 'Locations');
  const registry = page.getByRole('region', { name: 'Location registry' });
  await expect(registry.getByRole('cell').first()).toHaveText('PH');
  await expect(
    registry.getByRole('cell', { name: 'UTC+8', exact: true }).first(),
  ).toBeVisible();
  const singapore = registry.getByRole('row', { name: /SG Singapore/ });
  await runRecordAction(singapore, 'View holidays');
  const holidayYear = page.getByRole('group', { name: 'Year', exact: true });
  const currentYear = Number(await holidayYear.innerText());
  if (currentYear !== 2027)
    await action(
      holidayYear,
      currentYear < 2027 ? 'Next year' : 'Previous year',
    ).click();
  const holidays = section(page, 'Singapore holidays');
  await expect(
    holidays.getByRole('row', { name: /Hari Raya Puasa/ }),
  ).toContainText('est.');
  await expect(holidays.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await action(holidays, 'Close holidays').click();

  await action(locations, 'Location').click();
  await page
    .getByText('Location code and holiday source', { exact: true })
    .click();
  await save(page, 'New location', {
    Code: officeCode,
    Name: 'Japan',
    'Country or region': 'JP',
    'Time zone': 'Asia/Tokyo',
    'Calendar source': 'Public holidays, JP',
  });
  await runRecordAction(
    registry.getByRole('row', { name: new RegExp(`${officeCode} Japan`) }),
    'Edit',
  );
  await page
    .getByText('Location code and holiday source', { exact: true })
    .click();
  await expect(
    page
      .getByRole('form', { name: 'Edit Japan' })
      .getByLabel('Code', { exact: true }),
  ).not.toBeEditable();
  await save(page, 'Edit Japan', { Name: 'Tokyo Office' });
  await page.reload();
  await page.goto(destinations.locations);
  const tokyo = registry.getByRole('row', {
    name: new RegExp(`${officeCode} Tokyo Office`),
  });
  await expect(tokyo).toBeVisible();
  await runRecordAction(tokyo, 'Archive');
  await expect(tokyo).toHaveCount(0);
  await page.getByLabel('Show archived Locations').check();
  await expect(tokyo).toContainText('Archived');

  await page.goto(destinations.teams);
  const arts = section(page, 'ARTs and teams');
  const pis = section(page, 'Iterations');
  const iterations = section(page, 'Iterations');
  await newOrganizationRecord(arts, 'ART');
  await save(page, 'New ART', { Name: draftArt });
  await expect(
    arts.locator('summary').filter({ hasText: '+ New' }),
  ).toBeFocused();
  await pick(arts, 'ART', draftArt);
  const draftArtActions = group(arts, draftArt);
  await runRecordAction(draftArtActions, 'Rename');
  await action(page.getByRole('dialog'), 'Cancel').click();
  await expect(draftArtActions.locator('summary')).toBeFocused();
  await runRecordAction(draftArtActions, 'Rename');
  await save(page, 'Rename ART', { Name: paymentsArt });
  await page.reload();
  await pick(arts, 'ART', paymentsArt);
  await expect(group(arts, paymentsArt)).toBeVisible();
  await newOrganizationRecord(arts, 'ART');
  await save(page, 'New ART', { Name: spareArt });
  await newOrganizationRecord(arts, 'ART');
  await save(page, 'New ART', { Name: mistakeArt });
  await pick(arts, 'ART', mistakeArt);
  await runRecordAction(group(arts, mistakeArt), 'Archive');
  await arts.getByLabel('Show archived', { exact: true }).check();
  await pick(arts, 'ART', mistakeArt + ' (Archived)');
  await runRecordAction(group(arts, mistakeArt), 'Delete');
  await action(page.getByRole('dialog'), 'Confirm delete').click();
  await expect(arts.getByRole('option', { name: mistakeArt })).toHaveCount(0);
  await pick(arts, 'ART', paymentsArt);

  await page.clock.setFixedTime(new Date('2026-12-31T02:00:00Z'));
  await page.goto(destinations.cadence);
  await pick(page, 'ART', paymentsArt);
  const dates = { 'Start date': '2027-01-01', 'End date': '2027-01-29' };
  await action(pis, 'PI').click();
  await save(page, 'New PI', { Name: 'PI-2027', ...dates });
  await runRecordAction(group(pis, 'PI-2027'), 'Edit');
  await save(page, 'Edit PI-2027', { Name: 'PI-2027.1' });
  await page.reload();
  await pick(page, 'ART', paymentsArt);
  await expect(group(pis, 'PI-2027.1')).toBeVisible();
  await action(pis, 'PI').click();
  const clash = await fillForm(page, 'New PI', { Name: 'Overlap', ...dates });
  await expect(clash.getByRole('alert')).toContainText(/overlap/i);
  await action(clash, 'Cancel').click();
  await action(pis, 'PI').click();
  await save(page, 'New PI', {
    Name: 'PI-2027.2',
    'Start date': '2027-02-01',
    'End date': '2027-02-26',
  });
  await pick(page, 'ART', spareArt);
  await action(pis, 'PI').click();
  await save(page, 'New PI', { Name: 'Same dates', ...dates });
  await expect(group(pis, 'Same dates')).toBeVisible();
  await pick(page, 'ART', paymentsArt);

  await runRecordAction(group(pis, 'PI-2027.1'), 'New Sprint');
  const sprint = await fillForm(page, 'New Sprint', {
    Name: 'Weekend',
    'Start date': '2027-01-02',
    'End date': '2027-01-15',
  });
  await expect(sprint.getByRole('alert')).toHaveText(
    'Sprint dates must fall Monday through Friday',
  );
  await fillForm(
    page,
    'New Sprint',
    { Name: '', 'Start date': '2027-01-04', 'End date': '' },
    false,
  );
  await fillForm(page, 'New Sprint', { 'End date': '2027-01-15' }, false);
  await expect(sprint.getByLabel('Name', { exact: true })).toHaveValue('2702');
  await action(sprint, 'Add Sprint').click();
  await runRecordAction(group(iterations, '2702'), 'Edit');
  await save(page, 'Edit 2702', { Name: 'Sprint 5' });
  await page.reload();
  await pick(page, 'ART', paymentsArt);
  await expect(group(iterations, 'Sprint 5')).toContainText('Jan 4, 2027');
  await runRecordAction(group(pis, 'PI-2027.1'), 'New Sprint');
  const invalid = await fillForm(
    page,
    'New Sprint',
    {
      Name: 'IP',
      'Start date': '2027-01-15',
      'End date': '2027-02-01',
    },
    false,
  );
  await invalid.getByText('Sprint type', { exact: true }).click();
  await fillForm(page, 'New Sprint', { 'Iteration kind': 'IP' });
  await expect(invalid.getByRole('alert')).toContainText(/within/i);
  await fillForm(page, 'New Sprint', { 'End date': '2027-01-29' });
  await expect(invalid.getByRole('alert')).toContainText(/overlap/i);
  await fillForm(page, 'New Sprint', { 'Start date': '2027-01-18' });
  await expect(invalid).toHaveCount(0);
  await expect(group(iterations, 'IP')).toBeVisible();
  await runRecordAction(group(iterations, 'IP'), 'Archive');
  await expect(group(iterations, 'IP')).toHaveCount(0);
  await page.reload();
  await pick(page, 'ART', paymentsArt);
  await iterations.getByLabel('Show archived', { exact: true }).check();
  await action(iterations, 'Expand all').click();
  await expect(group(iterations, 'IP')).toContainText('Archived');
  await runRecordAction(group(iterations, 'IP'), 'Reactivate');
  await expect(group(iterations, 'IP')).not.toContainText('Archived');
  await action(iterations, 'Expand all').click();
  await expect(
    page.getByRole('region', { name: 'Sprints in PI-2027.1' }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Sprints in PI-2027.2' }),
  ).toBeVisible();
  await action(iterations, 'Collapse all').click();
  await expect(
    page.getByRole('region', { name: 'Sprints in PI-2027.1' }),
  ).toHaveCount(0);

  const teams = section(page, 'ARTs and teams');
  await page.goto(destinations.teams);
  await pick(page, 'ART', paymentsArt);
  const members = page.getByRole('region', { name: /^Members of / });
  await newOrganizationRecord(teams, 'Team');
  await save(page, 'New Team', { Name: 'Lead Team' });
  await runRecordAction(group(teams, 'Lead Team'), 'Edit');
  await save(page, 'Edit Lead Team', {
    Name: 'Palawan',
    'Sprint start': '1 day earlier',
  });
  await page.reload();
  await page.goto(destinations.teams);
  await pick(page, 'ART', paymentsArt);
  await expect(group(teams, 'Palawan')).toContainText('Starts 1 day earlier');
  await newOrganizationRecord(teams, 'Team');
  await save(page, 'New Team', { Name: 'Z Cebu' });
  await expect(group(teams, 'Z Cebu')).toBeVisible();
  await runRecordAction(group(teams, 'Palawan'), 'Add member');
  const addMember = page.getByRole('form', { name: 'Add member' });
  await expect(
    addMember.getByRole('option', { name: `${officeCode} · Tokyo Office` }),
  ).toHaveCount(0);
  await save(page, 'Add member', {
    Name: 'Jane Lee',
    Role: 'PO',
    Location: 'PH · Philippines',
  });
  await runRecordAction(group(members, 'Jane Lee'), 'Edit');
  await save(page, 'Edit Jane Lee', { Name: 'Jane Lee Edited' });
  await page.reload();
  await page.goto(destinations.teams);
  await pick(page, 'ART', paymentsArt);
  const jane = group(members, 'Jane Lee Edited');
  await expect(jane).toContainText('Excluded from dev capacity');
  await runRecordAction(jane, 'Move to another Team');
  await save(page, 'Move Jane Lee Edited', {
    'Move to': `Z Cebu · ${paymentsArt}`,
    'Effective from': '2099-12-01',
  });
  await expect(jane).toContainText('Pending move to Z Cebu');
  await runRecordAction(jane, 'Cancel pending move');
  await expect(jane).not.toContainText('Pending move');
  await runRecordAction(jane, 'Move to another Team');
  await save(page, 'Move Jane Lee Edited', {
    'Move to': `Z Cebu · ${paymentsArt}`,
  });
  await expect(jane).toHaveCount(0);
  await chooseTeam(teams, 'Z Cebu');
  await expect(jane).toBeVisible();
  await runRecordAction(jane, 'Move to another Team');
  await save(page, 'Move Jane Lee Edited', {
    'Move to': `Palawan · ${paymentsArt}`,
  });
  await chooseTeam(teams, 'Palawan');
  await expect(jane).toBeVisible();

  const memberUrl = new URL('/api/organization/members', page.url()).href;
  const rosterId = await group(teams, 'Palawan')
    .getByRole('button', { name: /^Palawan/ })
    .getAttribute('aria-controls');
  const teamId = rosterId!.replace('roster-', '');
  const officeRows = (await (
    await page.request.get('/api/organization/locations')
  ).json()) as { code: string; id: string }[];
  const sgId = officeRows.find((location) => location.code === 'SG')!.id;
  await runRecordAction(group(teams, 'Palawan'), 'Add member');
  await save(page, 'Add member', {
    Name: 'Scrum Lead',
    Role: 'SM',
    Location: 'SG · Singapore',
  });
  for (let index = 0; index < 12; index++) {
    expect(
      (
        await page.request.post(memberUrl, {
          data: {
            teamId,
            locationId: sgId,
            fullName: `Roster Member ${index + 1}`,
            initials: 'RM',
            role: 'Team member',
          },
        })
      ).status(),
    ).toBe(201);
  }
  await page.reload();
  await page.goto(destinations.teams);
  await pick(page, 'ART', paymentsArt);
  await expect(members.locator('[role="group"]')).toHaveCount(14);
  await action(teams, 'Expand all').click();
  await expect(
    page.getByRole('region', { name: 'Members of Z Cebu' }),
  ).toBeVisible();
  await chooseTeam(teams, 'Palawan');
  await expect(group(members, 'Scrum Lead')).toContainText(
    'Excluded from dev capacity',
  );
  const palawanMenu = group(teams, 'Palawan').locator('summary');
  await palawanMenu.click();
  await expect(action(group(teams, 'Palawan'), 'Delete')).toHaveCount(0);
  await palawanMenu.click();
  await jane.locator('summary').click();
  await expect(action(jane, 'Delete')).toHaveCount(0);
  await jane.locator('summary').click();
  const guardedDelete = await page.request.delete(
    `/api/organization/teams/${teamId}`,
  );
  expect(guardedDelete.status()).toBe(409);
  expect(await guardedDelete.text()).toMatch(/assignments/i);
  await runRecordAction(group(teams, 'Palawan'), 'Archive');
  await expect(group(teams, 'Palawan')).toHaveCount(0);
  await teams.getByLabel('Show archived', { exact: true }).check();
  await chooseTeam(teams, 'Palawan');
  await expect(jane).toBeVisible();
  await runRecordAction(group(teams, 'Palawan'), 'Reactivate');
  await expect(group(teams, 'Palawan')).not.toContainText('Archived');

  await page.goto(destinations.locations);
  await page.getByLabel('Show archived Locations').check();
  await runRecordAction(tokyo, 'Reactivate');
  await page.getByLabel('Show archived Locations').uncheck();
  await expect(tokyo).toBeVisible();
  await page.goto(destinations.cadence);
  await pick(page, 'ART', paymentsArt);
  const canonicalSprintDates = group(iterations, 'Sprint 5').locator('time');
  await expect(canonicalSprintDates.first()).toHaveAttribute(
    'datetime',
    '2027-01-04',
  );
  await expect(canonicalSprintDates.last()).toHaveAttribute(
    'datetime',
    '2027-01-15',
  );

  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const [name, path] of Object.entries(destinations)) {
      await page.goto(path);
      if (name === 'cadence') {
        await pick(page, 'ART', paymentsArt);
        await expect(group(iterations, 'Sprint 5')).toBeVisible();
      } else if (name === 'teams') {
        await pick(page, 'ART', paymentsArt);
        await expect(jane).toBeVisible();
      } else {
        await expect(tokyo).toBeVisible();
      }
      await checkAxe(page, 'header, main');
      await page.screenshot({
        path: info.outputPath(`${name}-${width}.png`),
        fullPage: true,
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
    expect(
      await registry.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await expect(registry.getByRole('columnheader')).toHaveText([
      'Code',
      'Location',
      'Time zone',
      'Members',
      'Actions',
    ]);
    await expect(locations).toHaveCSS('border-radius', '14px');
    await expect(
      registry.getByRole('columnheader', { name: 'Code' }),
    ).toHaveCSS('background-color', 'rgb(250, 248, 245)');
  }

  await page.clock.setFixedTime(new Date('2027-01-01T02:00:00Z'));
  await page.goto('/');
  const breadcrumb = page.getByRole('navigation', { name: 'Context' });
  const today = page.getByTestId('today-widget');
  const teamPicker = breadcrumb.getByRole('button', { name: /Switch Team/i });
  const piPicker = breadcrumb.getByRole('button', { name: /Switch PI/i });
  await teamPicker.click();
  const teamMenu = page.getByRole('menu', { name: 'Switch Team' });
  await expect(teamMenu.getByRole('group', { name: spareArt })).toHaveCount(0);
  const paymentTeams = teamMenu.getByRole('group', { name: paymentsArt });
  await paymentTeams.getByRole('menuitemradio', { name: 'Z Cebu' }).click();
  await expect(
    breadcrumb.getByRole('link', { name: paymentsArt }),
  ).toHaveAttribute('href', '/program-board');
  await expect(today).toContainText('PI-2027.1 · No active Sprint');
  await piPicker.click();
  await page.getByRole('menuitemradio', { name: /PI-2027.2/ }).click();
  await page.reload();
  await expect(teamPicker).toHaveAccessibleName(/Z Cebu/);
  await expect(piPicker).toHaveAccessibleName(/PI-2027.2/);
  await teamPicker.click();
  await paymentTeams.getByRole('menuitemradio', { name: 'Palawan' }).click();
  await piPicker.click();
  await page.getByRole('menuitemradio', { name: /PI-2027.1/ }).click();
  await expect(today).toContainText('PI-2027.1 · Sprint 5');
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        piPicker
          .getByText('PI-2027.1', { exact: true })
          .evaluate((label) => label.scrollWidth <= label.clientWidth),
      )
      .toBe(true);
    await checkAxe(page, 'header');
  }
  await profile(page).click();
  const account = page.getByRole('menu', { name: 'Account' });
  await expect(account).toContainText(`Palawan · ${paymentsArt}`);
  await account.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(page).toHaveURL(destinations.teams);
  await profile(page).click();
  await expect(account).toContainText(`Palawan · ${paymentsArt}`);
  expect(external).toEqual([]);
  expect(pageErrors).toEqual([]);
});
