import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  openRegistry,
  registryPost,
  seedRegistry,
} from '../support/registry-browser-fixture';
import type { RegistryView } from '../../src/domain/registry/read-models';

test.use({ actionTimeout: 15_000 });
let fixture: Awaited<ReturnType<typeof seedRegistry>>;
test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000);
  fixture = await seedRegistry(request, 'Workflow');
});
test.afterAll(async ({ request }) => {
  test.setTimeout(90_000);
  await fixture?.dispose(request);
});

const timeout = { timeout: 25_000 };
async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}
async function openNew(page: Page, name: 'project' | 'feature') {
  await page.getByLabel('New', { exact: true }).click();
  await page.getByRole('button', { name: `New ${name}`, exact: true }).click();
}

test('uses the registry workspace, edits the latest estimates and moves Features before deletion', async ({
  page,
  request,
}) => {
  test.setTimeout(210_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const expectedDuplicate =
      message.location().url.endsWith('/api/registry/projects') &&
      /status of 409\b/.test(message.text());
    if (!expectedDuplicate) pageErrors.push(message.text());
  });
  await openRegistry(page, fixture);
  const storage = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem('azusa:active-context:v1') ?? '{}'),
    );
  await page.getByLabel(`ART: ${fixture.artName}. Switch ART`).click();
  await page.getByRole('button', { name: fixture.otherArt }).click();
  await expect(
    page.getByLabel(`ART: ${fixture.otherArt}. Switch ART`),
  ).toHaveCSS('background-color', 'rgb(252, 239, 226)');
  await expect(
    page.getByText('No projects in ' + fixture.otherArt + ' yet'),
  ).toBeVisible(timeout);
  await expect.poll(storage).toMatchObject(fixture.context);
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByLabel(`ART: ${fixture.otherArt}. Switch ART`).click();
  await page.getByRole('button', { name: fixture.artName }).click();
  await expect(
    page.getByText('No projects in ' + fixture.artName + ' yet'),
  ).toBeVisible(timeout);
  await page.getByLabel('New', { exact: true }).click();
  await expect(
    page.getByRole('button', { name: /New feature/ }),
  ).toHaveAttribute('aria-disabled', 'true');
  await expect(
    page.getByText('Create a project first. Every feature belongs to one.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('Checkout Revamp');
  await expect(
    dialog
      .getByRole('radiogroup', { name: 'Project colour' })
      .getByRole('radio'),
  ).toHaveCount(16);
  await dialog.getByRole('radio', { name: 'Moss', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(dialog).toHaveCount(0, timeout);
  await expect(
    page.getByRole('status').filter({ hasText: 'Checkout Revamp created' }),
  ).toBeVisible();
  await openNew(page, 'project');
  await dialog
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('checkout revamp');
  await dialog
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  const error = dialog.getByRole('alert');
  await expect(error).toContainText('already has a project', timeout);
  await expect(
    dialog.getByRole('textbox', { name: 'Name', exact: true }),
  ).toHaveAttribute('aria-describedby', (await error.getAttribute('id'))!);
  await expectAccessible(page);
  await dialog
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('Platform Hygiene');
  await dialog
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(dialog).toHaveCount(0, timeout);
  const view = (await (
    await request.get(`/api/registry?trainId=${fixture.artId}`)
  ).json()) as RegistryView;
  const source = view.projects.find(
    (project) => project.name === 'Checkout Revamp',
  )!;
  const target = view.projects.find(
    (project) => project.name === 'Platform Hygiene',
  )!;
  const projects = page.getByRole('region', { name: 'Projects', exact: true });
  await projects.getByLabel('Actions for Checkout Revamp').click();
  await projects
    .getByRole('button', { name: 'Edit project', exact: true })
    .click();
  await dialog.locator('input[type="color"]').fill('#123456', { force: true });
  await expect(dialog.getByText('Colour · Custom')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0, timeout);

  await openNew(page, 'feature');
  await expect(dialog.getByPlaceholder('Next: F-1')).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: '+ Add a High-Level Estimate' }),
  ).toHaveAttribute('aria-expanded', 'false');
  await expect(
    dialog.getByRole('radio', { name: 'Sky', exact: true }),
  ).toHaveAttribute('aria-checked', 'true');
  await dialog
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('One-page checkout');
  await dialog
    .getByRole('combobox', { name: 'Project', exact: true })
    .selectOption(source.id);
  await dialog
    .getByRole('combobox', { name: 'Team', exact: true })
    .selectOption(fixture.teamId);
  await dialog
    .getByRole('combobox', { name: 'PI', exact: true })
    .selectOption(fixture.piId);
  await expect(
    dialog
      .getByRole('radiogroup', { name: 'Feature colour' })
      .getByRole('radio'),
  ).toHaveCount(16);
  await dialog
    .getByRole('button', { name: 'Create feature', exact: true })
    .click();
  await expect(dialog).toHaveCount(0, timeout);
  await expect(
    page.getByRole('button', { name: 'One-page checkout' }),
  ).toBeVisible(timeout);
  await registryPost(request, 'features', {
    projectId: source.id,
    owningTeamId: fixture.otherTeamId,
    piId: fixture.otherPiId,
    name: 'Address book',
    colorToken: 'mint',
  });
  await page.reload();
  const table = page.getByRole('table');
  await expect(
    table.getByRole('columnheader', { name: 'Key' }),
  ).toHaveAttribute('aria-sort', 'ascending', timeout);
  await table.getByRole('button', { name: 'Feature', exact: true }).click();
  await expect(
    table.getByRole('columnheader', { name: 'Feature' }),
  ).toHaveAttribute('aria-sort', 'ascending');
  await expect(table.getByRole('row').nth(1)).toContainText('Address book');
  const rowCell = await table
    .getByRole('row')
    .filter({ hasText: 'One-page checkout' })
    .getByRole('cell', { name: 'PI-2027.1' })
    .boundingBox();
  expect(rowCell).not.toBeNull();
  await page.mouse.click(
    rowCell!.x + rowCell!.width / 2,
    rowCell!.y + rowCell!.height / 2,
  );
  const detail = page.getByRole('dialog', { name: 'Feature details' });
  await expect(
    detail.getByRole('textbox', { name: 'Feature title' }),
  ).toHaveValue('One-page checkout', timeout);
  await expect(detail.locator('select, input[type="date"]')).toHaveCount(0);
  await detail.getByLabel('Team: Palawan', { exact: true }).click();
  await detail.getByRole('button', { name: 'Cebu', exact: true }).click();
  await expect(detail.getByLabel('Team: Cebu', { exact: true })).toBeVisible(
    timeout,
  );
  await detail.getByLabel('PI: PI-2027.1', { exact: true }).click();
  await detail.getByRole('button', { name: 'PI-2027.2', exact: true }).click();
  await expect(detail.getByLabel('PI: PI-2027.2', { exact: true })).toBeVisible(
    timeout,
  );
  await detail.getByLabel('Project: Checkout Revamp', { exact: true }).click();
  await detail
    .getByRole('button', { name: 'Platform Hygiene', exact: true })
    .click();
  await expect(
    detail.getByLabel('Project: Platform Hygiene', { exact: true }),
  ).toBeVisible(timeout);
  await detail.getByLabel('Project: Platform Hygiene', { exact: true }).click();
  await detail
    .getByRole('button', { name: 'Checkout Revamp', exact: true })
    .click();
  await expect(
    detail.getByLabel('Project: Checkout Revamp', { exact: true }),
  ).toBeVisible(timeout);
  const noDate = detail.getByLabel('Target date: No target date', {
    exact: true,
  });
  await noDate.click();
  await page.keyboard.press('Escape');
  await expect(noDate).toBeFocused();
  await expect(detail).toBeVisible();
  await noDate.press('Enter');
  await detail.getByRole('button', { name: 'Next month' }).click();
  const calendarDays = detail
    .getByRole('group', { name: 'Days of the month' })
    .getByRole('button');
  const dayName = await calendarDays.nth(1).getAttribute('aria-label');
  await calendarDays.first().press('ArrowRight');
  await expect(calendarDays.nth(1)).toBeFocused();
  await calendarDays.nth(1).press('Enter');
  const selectedDate = detail.getByLabel(`Target date: ${dayName}`, {
    exact: true,
  });
  await expect(selectedDate).toBeVisible(timeout);
  await selectedDate.click();
  await detail.getByRole('button', { name: 'Clear target date' }).click();
  await expect(noDate).toBeVisible(timeout);
  await detail
    .getByRole('textbox', { name: 'Feature title' })
    .fill('Checkout in one page');
  await detail.getByRole('textbox', { name: 'Feature title' }).press('Enter');
  await expect(
    detail
      .getByRole('status')
      .filter({ hasText: 'Checkout in one page saved' }),
  ).toBeVisible(timeout);
  const addRevision = async (value: string) => {
    await detail.getByRole('button', { name: '+ Add revision' }).click();
    const edit = page.getByRole('dialog', { name: /Add estimate revision/ });
    await edit.getByRole('spinbutton', { name: 'Estimate value' }).fill(value);
    await edit
      .getByRole('textbox', { name: 'Note · optional' })
      .fill('Scope update ' + value);
    await edit
      .getByRole('button', { name: 'Add revision', exact: true })
      .click();
    await expect(edit).toHaveCount(0, timeout);
  };
  await addRevision('1');
  await expect(
    detail.getByRole('region', { name: 'Estimate History' }),
  ).toContainText('1 day');
  await addRevision('2');
  const listed = (await (
    await request.get(`/api/registry?trainId=${fixture.artId}`)
  ).json()) as RegistryView;
  const updated = listed.features.find(
    (feature) => feature.featureKey === 'F-1',
  )!;
  const read = async () =>
    (await (await request.get(`/api/registry/features/${updated.id}`)).json())
      .feature;
  const patch = async (id: string) =>
    request.patch(`/api/registry/features/${updated.id}/estimates/${id}`, {
      data: { value: 5 },
    });
  const [first, second] = (await read()).estimateHistory;
  expect((await patch(first.id)).status()).toBe(409);
  await expect(
    detail.getByRole('button', { name: 'Edit Revision 1' }),
  ).toHaveCount(0);
  await detail.getByRole('button', { name: 'Edit Revision 2' }).click();
  const edit = page.getByRole('dialog', { name: /Edit Revision 2/ });
  await edit.getByRole('spinbutton', { name: 'Estimate value' }).fill('4.5');
  await edit.getByText('Weeks', { exact: true }).click();
  const weeks = edit.getByRole('radio', { name: 'Weeks' });
  await expect(weeks).toBeChecked();
  await weeks.press('ArrowRight');
  await expect(edit.getByRole('radio', { name: 'SP' })).toBeChecked();
  await edit.getByRole('radio', { name: 'SP' }).press('ArrowLeft');
  await expect(weeks).toBeChecked();
  await edit.getByRole('button', { name: 'Save revision' }).click();
  await expect(edit).toHaveCount(0, timeout);
  await expect(
    detail.getByRole('region', { name: 'Estimate History' }),
  ).toContainText('edited');
  await expect(
    detail.getByRole('region', { name: 'Estimate History' }),
  ).toContainText('4.5 weeks');
  await addRevision('3');
  expect((await patch(second.id)).status()).toBe(409);
  expect((await read()).estimateHistory[0]).toEqual(first);
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await expectAccessible(page);
  }
  await detail.getByRole('button', { name: 'Close', exact: true }).click();
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await expectAccessible(page);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await projects.getByLabel('Actions for Checkout Revamp').click();
  await projects
    .getByRole('button', { name: 'Delete project', exact: true })
    .click();
  await expect(dialog).toHaveText(/Checkout Revamp still has features/);
  await dialog.getByRole('button', { name: 'Show its features' }).click();
  await expect(
    page.getByRole('heading', { name: 'Checkout Revamp' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await projects.getByLabel('Actions for Checkout Revamp').click();
  await projects
    .getByRole('button', { name: 'Delete project', exact: true })
    .click();
  await dialog
    .getByRole('combobox', { name: 'Move them to' })
    .selectOption(target.id);
  await dialog.getByRole('button', { name: 'Move 2 features' }).click();
  await expect(dialog).toHaveCount(0, timeout);
  await expect(
    page.getByRole('status').filter({ hasText: 'Moved 2 features' }),
  ).toBeVisible();
  await expect(
    table.getByRole('row').filter({ hasText: 'Checkout in one page' }),
  ).toContainText('Platform Hygiene');
  await projects.getByLabel('Actions for Checkout Revamp').click();
  await projects
    .getByRole('button', { name: 'Delete project', exact: true })
    .click();
  await expect(dialog.getByRole('heading')).toHaveText(
    'Delete Checkout Revamp?',
  );
  await dialog
    .getByRole('button', { name: 'Delete project', exact: true })
    .click();
  await expect(
    projects.getByRole('button', { name: /Checkout Revamp/ }),
  ).toHaveCount(0, timeout);
  await table.getByLabel('Actions for F-1').click();
  await table
    .getByRole('button', { name: 'Delete feature', exact: true })
    .click();
  await expect(dialog).toContainText('its 3 estimate revisions');
  await dialog
    .getByRole('button', { name: 'Delete feature', exact: true })
    .click();
  await expect(
    table.getByRole('button', { name: 'Checkout in one page' }),
  ).toHaveCount(0, timeout);
  await openNew(page, 'feature');
  await expect(dialog.getByPlaceholder('Next: F-3')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.reload();
  await expect(
    table.getByRole('row').filter({ hasText: 'Address book' }),
  ).toContainText('Platform Hygiene', timeout);
  await expect(
    table.getByRole('button', { name: 'Checkout in one page' }),
  ).toHaveCount(0, timeout);
  expect(pageErrors).toEqual([]);
  await expect.poll(storage).toMatchObject(fixture.context);
});

test('recovers from a registry read error and shows where to configure an ART', async ({
  page,
}) => {
  let available = false;
  await page.route('**/api/registry*', (route) =>
    available
      ? route.fulfill({
          json: {
            trains: [],
            selectedTrainId: null,
            nextFeatureKey: null,
            projects: [],
            features: [],
            teams: [],
            pis: [],
          },
        })
      : route.fulfill({
          status: 503,
          json: {
            error: {
              code: 'DB_UNAVAILABLE',
              message: 'Registry is unavailable.',
              details: [],
            },
          },
        }),
  );
  await page.goto('/projects');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Registry is unavailable.' }),
  ).toBeVisible(timeout);
  available = true;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Settings › ARTs and teams' }),
  ).toHaveAttribute('href', '/settings/organization/arts-and-teams');
});
