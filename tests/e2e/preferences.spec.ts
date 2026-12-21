import { expect, type Page } from '@playwright/test';
import type { getOrganizationContextTree } from '../../src/application/organization/cadence-service';
import { capacityBrowserIds as ids } from '../support/capacity-browser-fixture';
import { requestJson } from '../support/calendar-browser-fixture';
import {
  bindMember,
  preferencesTest as test,
  readPreferences,
  unlinkMember,
} from '../support/preferences-browser-fixture';

const routes = {
  profile: '/preferences/profile',
  time: '/preferences/time-and-calendar',
  startup: '/preferences/start-up',
  settings: '/settings/organization/arts-and-teams',
};
const contextKey = 'azusa:active-context:v1';

function gate() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

async function menuPreferences(page: Page) {
  await page.getByRole('button', { name: /Account menu/ }).click();
  await page
    .getByRole('menuitem', { name: 'Preferences', exact: true })
    .click();
  await expect(page).toHaveURL(routes.profile);
}

async function edit(page: Page, field: string, value: string) {
  const input = page.getByRole('textbox', {
    name: field,
    exact: true,
  });
  await input.fill(value);
  await input.press('Enter');
}

async function pickTimeZone(
  page: Page,
  field: string,
  query: string,
  exact?: string,
) {
  const trigger = page.getByRole('button', {
    name: new RegExp('^' + field + ':'),
  });
  if ((await trigger.getAttribute('aria-expanded')) === 'false')
    await trigger.click();
  const search = page.getByRole('combobox', { name: 'Search time zones' });
  await expect(search).toBeFocused();
  await search.fill(query);
  if (exact)
    await page.getByRole('option', { name: exact, exact: true }).click();
  else {
    await expect(page.getByRole('option')).toHaveCount(1);
    await search.press('Enter');
  }
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
}

async function navigate(page: Page, name: string) {
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name, exact: true })
    .click();
}

test('explicit linking, autosaved identity and live Settings edits', async ({
  page,
  request,
  people,
}) => {
  test.setTimeout(180_000);
  const empty = await readPreferences(request);
  let databaseAvailable = false;
  await page.route('**/api/preferences', (route) =>
    databaseAvailable
      ? route.fulfill({ json: { ...empty, selectableMembers: [] } })
      : route.fulfill({
          status: 503,
          json: {
            error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable.' },
          },
        }),
  );
  await page.goto('/preferences');
  await expect(
    page.getByRole('heading', { name: 'Preferences unavailable' }),
  ).toBeVisible();
  databaseAvailable = true;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText(/No active Members are available/)).toBeVisible();
  await page.getByRole('link', { name: 'Settings › ARTs and teams' }).click();
  await expect(page).toHaveURL(routes.settings);
  await page.unroute('**/api/preferences');
  await menuPreferences(page);
  const link = page.getByRole('button', { name: 'Link profile' });
  await expect(link).toBeDisabled();
  expect((await readPreferences(request)).status).toBe('unlinked');
  await page.getByLabel('Member').selectOption(people.sam);
  await link.click();
  await expect(
    page.getByRole('region', { name: 'Team details' }),
  ).toContainText('Scrum Master');
  await expect(
    page.getByRole('region', { name: 'Team details' }).getByRole('textbox'),
  ).toHaveCount(0);

  await edit(page, 'Display name', 'Samuel Morales');
  await expect(
    page.getByRole('button', { name: 'Account menu for Samuel Morales' }),
  ).toBeVisible();
  await edit(page, 'Short name', 'Sami');
  const initials = page.getByRole('textbox', { name: 'Initials', exact: true });
  await initials.fill('smo');
  await expect(page.getByTestId('avatar-preview')).toHaveText('SMO');
  await initials.press('Enter');
  await page.getByRole('radio', { name: '#2E8B57' }).check();
  await expect(page.getByTestId('avatar-preview')).toHaveCSS(
    'color',
    'rgb(0, 0, 0)',
  );
  await page.getByLabel('Custom colour').fill('#787878');
  await expect(
    page.getByRole('button', { name: 'Account menu for Samuel Morales' }),
  ).toHaveCSS('background-color', 'rgb(120, 120, 120)');
  await page.reload();
  await expect(page.getByLabel('Short name')).toHaveValue('Sami');
  await expect(page.getByLabel('Initials')).toHaveValue('SMO');
  await expect(page.getByLabel('Custom colour')).toHaveValue('#787878');

  await page.getByRole('link', { name: 'Settings › ARTs and teams' }).click();
  await expect(page).toHaveURL(routes.settings);
  await page.getByLabel('ART', { exact: true }).selectOption(ids.art);
  const team = page.getByRole('group', { name: 'Palawan', exact: true });
  const roster = team.getByRole('button', { name: /^Palawan/ });
  if ((await roster.getAttribute('aria-expanded')) === 'false')
    await roster.click();
  const row = page.getByRole('group', { name: 'Samuel Morales', exact: true });
  await expect(row).toContainText('SMO');
  await row.locator('summary').click();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const editor = page.getByRole('form', { name: 'Edit Samuel Morales' });
  await editor.getByLabel('Name', { exact: true }).fill('Samuel from Settings');
  await editor.getByText('Team member', { exact: true }).click();
  await expect(
    editor.getByRole('radio', { name: 'Team member', exact: true }),
  ).toBeChecked();
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('group', { name: 'Samuel from Settings', exact: true }),
  ).toBeVisible();
  await menuPreferences(page);
  await expect(page.getByLabel('Display name')).toHaveValue(
    'Samuel from Settings',
  );
  await expect(
    page.getByRole('region', { name: 'Team details' }),
  ).toContainText('Team member');

  await page.goto(`/capacity?teamId=${ids.team}&piId=${ids.pi}`);
  const capacityMember = page.getByRole('rowheader', {
    name: /^Samuel from Settings/,
  });
  await expect(capacityMember).toBeVisible({ timeout: 20_000 });
  await expect(capacityMember.getByText('SMO', { exact: true })).toHaveCSS(
    'background-color',
    'rgb(120, 120, 120)',
  );
  await expect(
    page.getByRole('button', { name: 'Account menu for Samuel from Settings' }),
  ).toHaveText('SMO');
  const { trains } = await requestJson<
    Awaited<ReturnType<typeof getOrganizationContextTree>>
  >(request, 'organization/context');
  const iterations = trains
    .find(({ id }) => id === ids.art)!
    .pis.find(({ id }) => id === ids.pi)!.iterations;
  await page.goto(
    `/calendar?teamId=${ids.team}&piId=${ids.pi}&iterationId=${iterations[0]!.id}`,
  );
  await expect(
    page
      .getByRole('table', { name: 'Sprint calendar' })
      .getByText('Sami', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Account menu for Samuel from Settings' }),
  ).toHaveCSS('background-color', 'rgb(120, 120, 120)');
});

test('unlink preserves preferences, rejects a stale confirmation and closes when refreshed', async ({
  page,
  request,
  browser,
  baseURL,
  people,
}) => {
  test.setTimeout(150_000);
  const alex = await people.create('Alex Reyes', 'AR');
  const other = await browser.newContext({ baseURL });
  try {
    await bindMember(request, people.sam);
    await requestJson(
      request,
      'preferences',
      { memberId: people.sam, weekStartsOn: 'sunday' },
      'PATCH',
    );
    await page.goto(routes.profile);
    const open = page.getByRole('button', { name: 'Not you? Unlink' });
    const confirm = page.getByRole('dialog', { name: 'Unlink local profile?' });
    await open.click();
    await confirm.getByRole('button', { name: 'Unlink', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Link profile' }),
    ).toBeDisabled();
    await page.getByLabel('Member').selectOption(people.sam);
    await page.getByRole('button', { name: 'Link profile' }).click();
    await expect(open).toBeVisible();
    expect((await readPreferences(request)).preferences?.weekStartsOn).toBe(
      'sunday',
    );

    await open.click();
    await unlinkMember(other.request, people.sam);
    await bindMember(other.request, alex);
    const stale = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/preferences/operator') &&
        response.request().method() === 'DELETE',
    );
    await confirm.getByRole('button', { name: 'Unlink', exact: true }).click();
    expect((await stale).status()).toBe(409);
    await expect(confirm).toBeHidden();
    await expect(page.getByLabel('Display name')).toHaveValue('Alex Reyes');
    expect((await readPreferences(request)).activeMember?.id).toBe(alex);

    await unlinkMember(other.request, alex);
    await bindMember(other.request, people.sam);
    await page.reload();
    await expect(page.getByLabel('Display name')).toHaveValue('Sam Morales');
    const intercepted = gate();
    const releaseGet = gate();
    const deletes: string[] = [];
    page.on('request', (entry) => {
      if (
        entry.url().endsWith('/api/preferences/operator') &&
        entry.method() === 'DELETE'
      )
        deletes.push(entry.url());
    });
    await page.route(
      '**/api/preferences',
      async (route) => {
        intercepted.release();
        await releaseGet.wait;
        await route.continue();
      },
      { times: 1 },
    );
    await page
      .getByRole('button', { name: 'Account menu for Sam Morales' })
      .click();
    await intercepted.wait;
    await page.keyboard.press('Escape');
    await open.click();
    await expect(confirm).toBeVisible();
    try {
      await unlinkMember(other.request, people.sam);
      await bindMember(other.request, alex);
    } finally {
      releaseGet.release();
    }
    await expect(confirm).toBeHidden();
    await expect(page.getByLabel('Display name')).toHaveValue('Alex Reyes');
    expect(deletes).toEqual([]);
    expect((await readPreferences(request)).activeMember?.id).toBe(alex);

    await requestJson(
      request,
      `organization/members/${alex}`,
      { recordStatus: 'archived' },
      'PATCH',
    );
    await page.reload();
    await expect(
      page.getByText('The linked profile for Alex Reyes is archived.', {
        exact: false,
      }),
    ).toBeVisible();
  } finally {
    await other.close();
  }
});

test('autosaves stay ordered across endpoints and ignore an older read', async ({
  page,
  request,
  people,
}) => {
  test.setTimeout(120_000);
  await bindMember(request, people.sam);
  await page.goto(routes.profile);
  await expect(page.getByLabel('Display name')).toHaveValue('Sam Morales');

  const readStarted = gate();
  const releaseRead = gate();
  await page.route(
    '**/api/preferences',
    async (route) => {
      const oldState = await route.fetch();
      readStarted.release();
      await releaseRead.wait;
      await route.fulfill({ response: oldState });
    },
    { times: 1 },
  );
  await page
    .getByRole('button', { name: 'Account menu for Sam Morales' })
    .click();
  await page.keyboard.press('Escape');
  await readStarted.wait;
  const delayedRead = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/preferences') &&
      response.request().method() === 'GET',
  );
  try {
    await edit(page, 'Display name', 'First successful name');
    await expect(
      page.getByRole('button', {
        name: 'Account menu for First successful name',
      }),
    ).toBeVisible();
  } finally {
    releaseRead.release();
  }
  await (await delayedRead).finished();
  await expect(page.getByLabel('Display name')).toHaveValue(
    'First successful name',
  );

  const firstWrite = gate();
  const releaseWrite = gate();
  const responses: number[] = [];
  const starts: string[] = [];
  page.on('response', (response) => {
    if (
      response.url().includes('/api/preferences') &&
      response.request().method() === 'PATCH'
    )
      responses.push(response.status());
  });
  await page.route('**/api/preferences/profile', async (route) => {
    const patch = route.request().postDataJSON();
    starts.push(patch.fullName ? 'name' : 'short name');
    if (patch.fullName) {
      firstWrite.release();
      await releaseWrite.wait;
      await route.continue();
    } else {
      await route.fulfill({
        status: 400,
        json: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Short name could not be saved.',
            details: [],
          },
        },
      });
    }
  });
  await page.route('**/api/preferences', async (route) => {
    if (route.request().method() === 'PATCH') starts.push('time');
    await route.continue();
  });
  try {
    await edit(page, 'Display name', 'Queued profile name');
    await firstWrite.wait;
    await expect(page.locator('main header').getByRole('status')).toHaveText(
      'Saving…',
    );
    await edit(page, 'Short name', 'Rejected short name');
    await page
      .getByRole('link', { name: 'Time and calendar', exact: true })
      .click();
    await pickTimeZone(
      page,
      'Select your time zone',
      'UTC+00:00',
      'UTC+00:00 · UTC',
    );
    await expect(page.locator('main header').getByRole('status')).toHaveText(
      'Saving…',
    );
    expect(starts).toEqual(['name']);
  } finally {
    releaseWrite.release();
  }
  const saveStatus = page.locator('main header').getByRole('status');
  await expect(saveStatus).toHaveText('Saved');
  await expect(
    page.getByRole('button', { name: /^Select your time zone:/ }),
  ).toHaveText('UTC+00:00 · UTC');
  await expect(
    page.getByRole('button', { name: 'Account menu for Queued profile name' }),
  ).toBeVisible();
  expect(starts).toEqual(['name', 'short name', 'time']);
  expect(responses).toEqual([200, 400, 200]);
  await expect(saveStatus).toBeEmpty();
  await page.getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page.getByLabel('Short name')).toHaveValue('Sam');
  await page.reload();
  await expect(page.getByLabel('Display name')).toHaveValue(
    'Queued profile name',
  );
  expect((await readPreferences(request)).preferences?.homeTimeZone).toBe(
    'UTC',
  );
  await edit(page, 'Short name', 'Try again');
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'Short name could not be saved.' }),
  ).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Short name/ })).toHaveValue(
    'Sam',
  );
});

test('searchable time zones drive the clocks and week start persists', async ({
  page,
  request,
  people,
}) => {
  test.setTimeout(120_000);
  await bindMember(request, people.sam);
  await page.clock.setFixedTime(new Date('2027-01-03T20:30:00Z'));
  await page.addInitScript(() => {
    const supported = Intl.supportedValuesOf;
    Intl.supportedValuesOf = (key) =>
      key === 'timeZone' ? ['America/New_York'] : supported(key);
  });
  const state = await readPreferences(request);
  await page.goto(routes.time);
  const home = page.getByRole('button', { name: /^Select your time zone:/ });
  await expect(home).toHaveText('UTC+08:00 · Asia · Manila');
  await home.press('ArrowDown');
  const search = page.getByRole('combobox', { name: 'Search time zones' });
  const choices = page.getByRole('option');
  await expect(choices).toHaveCount(state.supportedTimeZones.length);
  await expect(choices.first()).toContainText('UTC+14:00');
  await expect(choices.last()).toContainText('UTC−11:00');
  await search.press('ArrowDown');
  await expect(search).toHaveAttribute(
    'aria-activedescendant',
    (await choices.nth(1).getAttribute('id'))!,
  );
  await search.fill('no such time zone');
  await expect(page.getByText('No matching time zones.')).toBeVisible();
  await search.press('Escape');
  await expect(home).toBeFocused();
  await pickTimeZone(
    page,
    'Select your time zone',
    'UTC+00:00',
    'UTC+00:00 · UTC',
  );
  await expect(home).toHaveText('UTC+00:00 · UTC');
  const add = page.getByRole('button', { name: 'Add clock' });
  await add.click();
  const first = page.getByRole('button', {
    name: /^Additional clock 1:/,
  });
  await expect(search).toBeFocused();
  await expect(
    page.getByRole('option', { name: 'UTC+00:00 · UTC', exact: true }),
  ).toHaveCount(0);
  const sampleLabels = [
    'UTC+09:00 · Asia · Tokyo',
    'UTC+08:45 · Australia · Eucla',
    'UTC+05:30 · Asia · Kolkata',
    'UTC+01:00 · Europe · Paris',
    'UTC+01:00 · Europe · Warsaw',
    'UTC+00:00 · Europe · London',
    'UTC−05:00 · America · New York',
    'UTC−06:00 · America · Chicago',
  ];
  expect(
    (await choices.allTextContents()).filter((label) =>
      sampleLabels.includes(label),
    ),
  ).toEqual(sampleLabels);
  await pickTimeZone(page, 'Additional clock 1', '+5:30 kolkata');
  await expect(first).toHaveText('UTC+05:30 · Asia · Kolkata');
  await add.click();
  const second = page.getByRole('button', {
    name: /^Additional clock 2:/,
  });
  await expect(page.getByRole('option', { name: /Kolkata/ })).toHaveCount(0);
  await pickTimeZone(page, 'Additional clock 2', '-6:00 chicago');
  await expect(second).toHaveText('UTC−06:00 · America · Chicago');
  await expect(add).toBeDisabled();
  await expect(add).toHaveAttribute('title', 'Up to 2 more clocks');
  const preview = page.getByRole('region', { name: 'Today widget preview' });
  await expect(preview.locator('time')).toHaveText(['2030h', '0200h', '1430h']);
  await expect(preview).toContainText('2027/01/03');

  await expect(page.getByRole('radio', { name: 'Monday' })).toBeChecked();
  await page.getByRole('radio', { name: 'Sunday' }).check();
  await expect(preview).toContainText('CW53');
  await expect
    .poll(
      async () => (await readPreferences(request)).preferences?.weekStartsOn,
    )
    .toBe('sunday');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Sunday' })).toBeChecked();
  await expect(second).toHaveText('UTC−06:00 · America · Chicago');
  await page.goto(`/capacity?teamId=${ids.team}&piId=${ids.pi}`);
  await expect(page.getByTestId('today-widget').locator('time')).toHaveText([
    '2030h',
    '0200h',
    '1430h',
  ]);
  // The clocks render before Capacity applies the deep link to the shared context.
  await expect(page).toHaveURL('/capacity');
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? '{}'),
        contextKey,
      ),
    )
    .toMatchObject({ teamId: ids.team, piId: ids.pi });
  await page.goto('/calendar');
  const calendar = page.getByRole('table', { name: 'Sprint calendar' });
  await expect(calendar).toBeVisible();
  const originalHeaders = await calendar
    .getByRole('columnheader')
    .allTextContents();
  expect(originalHeaders.length).toBeGreaterThan(7);
  await page.goto(routes.time);
  await page.getByRole('radio', { name: 'Monday' }).check();
  await expect(page.getByRole('radio', { name: 'Monday' })).toBeChecked();
  await page.getByRole('button', { name: 'Remove additional clock 2' }).click();
  await expect(add).toBeEnabled();
  await page.goto('/calendar');
  await expect(calendar.getByRole('columnheader')).toHaveText(originalHeaders);
});

test('startup is tab-scoped and explicit Team context survives later defaults', async ({
  page,
  context,
  request,
  people,
}) => {
  test.setTimeout(180_000);
  // Cold compilation can trigger a dev-server reload during the launch redirect.
  for (const href of ['/calendar', '/capacity']) {
    await expect(await request.get(href), `Warm ${href}`).toBeOK();
  }
  await bindMember(request, people.sam);
  await page.clock.setFixedTime(new Date('2027-01-11T10:00:00Z'));
  await page.addInitScript(
    ({ key, legacyTeam, trainId }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({ trainId, teamId: legacyTeam }),
        );
    },
    { key: contextKey, legacyTeam: ids.team, trainId: ids.art },
  );
  await requestJson(
    request,
    'preferences',
    { memberId: people.sam, defaultTeamId: ids.cebu },
    'PATCH',
  );
  await page.goto(routes.startup);
  const screen = page.getByLabel('Screen');
  await expect(screen.locator('option')).toHaveText([
    'Capacity planner',
    'Team calendar',
  ]);
  await screen.selectOption('calendar');
  await expect
    .poll(
      async () => (await readPreferences(request)).preferences?.startupScreen,
    )
    .toBe('calendar');

  const launch = await context.newPage();
  await launch.goto('/');
  await expect(launch).toHaveURL('/calendar');
  await navigate(launch, 'Team PI board');
  await expect(launch).toHaveURL('/');
  await launch.close();

  const direct = await context.newPage();
  await direct.goto('/capacity');
  await expect(
    direct.getByRole('button', { name: 'Account menu for Sam Morales' }),
  ).toBeVisible();
  await navigate(direct, 'Team PI board');
  await expect(direct).toHaveURL('/');
  await direct.close();

  const slow = await context.newPage();
  const intercepted = gate();
  const release = gate();
  // Strict Mode and development reloads may issue more than one initial read.
  // Hold every read until explicit navigation completes.
  await slow.route('**/api/preferences', async (route) => {
    intercepted.release();
    await release.wait;
    await route.continue().catch(() => {});
  });
  try {
    await slow.goto('/');
    await intercepted.wait;
    await navigate(slow, 'ART program board');
    await expect(slow).toHaveURL('/program-board');
  } finally {
    release.release();
  }
  await expect(
    slow.getByRole('button', { name: 'Account menu for Sam Morales' }),
  ).toBeVisible();
  await expect(slow).toHaveURL('/program-board');
  await slow.close();

  await page.goto('/iteration');
  const header = page.getByRole('navigation', { name: 'Context' });
  await expect(
    header.getByRole('button', { name: /Team: Cebu/ }),
  ).toBeVisible();
  await page.reload();
  await header.getByRole('button', { name: /Team: Cebu/ }).click();
  await page
    .getByRole('group', { name: 'Payments ART', exact: true })
    .getByRole('menuitemradio', { name: 'Palawan', exact: true })
    .click();
  await header.getByRole('button', { name: /PI: PI-2027\.1/ }).click();
  await page.getByRole('menuitemradio', { name: /PI-2027\.2/ }).click();
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)!),
        contextKey,
      ),
    )
    .toMatchObject({ explicit: true, teamId: ids.team, piId: ids.emptyPi });

  await menuPreferences(page);
  await page.getByRole('link', { name: 'Start-up', exact: true }).click();
  await page.getByLabel('ART', { exact: true }).selectOption(ids.otherArt);
  await expect(page.getByLabel('Team', { exact: true })).toHaveValue(
    ids.otherTeam,
  );
  await page.goto('/iteration');
  await expect(
    header.getByRole('button', { name: /Team: Palawan/ }),
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: /PI: PI-2027\.2/ }),
  ).toBeVisible();
  await requestJson(
    request,
    `organization/teams/${ids.otherTeam}`,
    { recordStatus: 'archived' },
    'PATCH',
  );
  try {
    await page.goto(routes.startup);
    await expect(
      page.getByText(/previous default Team is unavailable/),
    ).toBeVisible();
    await page.getByLabel('Team', { exact: true }).selectOption('');
    await expect
      .poll(
        async () => (await readPreferences(request)).preferences?.defaultTeamId,
      )
      .toBeNull();
  } finally {
    await requestJson(
      request,
      `organization/teams/${ids.otherTeam}`,
      { recordStatus: 'active' },
      'PATCH',
    );
  }
});
