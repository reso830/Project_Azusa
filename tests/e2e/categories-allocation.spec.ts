import AxeBuilder from '@axe-core/playwright';
import {
  expect as baseExpect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { getServerTodayIsoDate } from '../../src/domain/calendar/iso-week';

const expect = baseExpect.configure({ timeout: 15_000 });
const catalogName = 'ART Work Categories';
const feature = 'Feature development';
const debt = 'Technical debt';
const fixtureArts: string[] = [];

test.afterEach(async ({ request }) => {
  // The shell smoke test expects an empty active organization.
  for (const id of fixtureArts.splice(0)) {
    const response = await request.patch(`/api/organization/trains/${id}`, {
      data: { recordStatus: 'archived' },
    });
    expect(response.ok(), await response.text()).toBe(true);
  }
});

async function post(request: APIRequestContext, path: string, data: object) {
  const response = await request.post(`/api/organization/${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

function dateAt(offset: number) {
  const date = new Date(`${getServerTodayIsoDate()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

async function fixture(request: APIRequestContext) {
  const suffix = crypto.randomUUID().slice(0, 6);
  const art = await post(request, 'trains', { name: `Payments ART ${suffix}` });
  fixtureArts.push(art.id);
  const other = await post(request, 'trains', {
    name: `Core Platform ART ${suffix}`,
  });
  fixtureArts.push(other.id);
  const trainId: string = art.id;
  const palawan = await post(request, 'teams', { trainId, name: 'Palawan' });
  const cebu = await post(request, 'teams', { trainId, name: 'Cebu' });
  for (const [name, start, end] of [
    ['Past PI', -89, -30],
    ['PI-2027.1', 1, 60],
    ['PI-2027.2', 91, 150],
  ] as const) {
    await post(request, 'pis', {
      trainId,
      name,
      startDate: dateAt(start),
      endDate: dateAt(end),
    });
  }
  return {
    trainId,
    otherId: other.id as string,
    palawanId: palawan.id as string,
    cebuId: cebu.id as string,
  };
}

const region = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });
async function open(page: Page, trainId: string) {
  await page.getByLabel('ART', { exact: true }).selectOption(trainId);
}

test('work categories, ART default validation, lifecycle and accessibility', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const { trainId, otherId } = await fixture(request);
  const external: string[] = [];
  page.on('request', (outgoing) => {
    const target = outgoing.url();
    if (
      target.startsWith('http') &&
      new URL(target).origin !== 'http://127.0.0.1:3100'
    )
      external.push(target);
  });
  const catalog = region(page, catalogName);
  async function recordAction(name: string, action: string) {
    const record = row(name);
    await record.locator('summary, button[aria-haspopup="menu"]').click();
    await record
      .getByRole('menuitem', { name: action, exact: true })
      .or(record.getByRole('button', { name: action, exact: true }))
      .click();
  }
  const row = (name: string) =>
    catalog.getByRole('group', { name, exact: true });
  const artDefault = (name: string) =>
    catalog.getByLabel(`${name} ART default percentage`, { exact: true });
  const saveDefaults = catalog.getByRole('button', {
    name: 'Save ART defaults',
  });
  async function reload() {
    await page.reload();
    await open(page, trainId);
  }
  async function add(name: string, role: string, allocation = '0') {
    await catalog.getByRole('button', { name: 'Add Category' }).click();
    const editor = page.getByRole('form', { name: 'New category' });
    await editor.getByLabel('Name', { exact: true }).fill(name);
    await editor.getByLabel('Short label').fill('EX');
    await editor.getByRole('radio', { name: role }).check();
    await editor.getByLabel('Capacity allocation').fill(allocation);
    await editor.getByRole('button', { name: 'Create category' }).click();
    return editor;
  }

  await page.goto('/settings/art/work-categories');
  await open(page, trainId);
  await expect(
    catalog.getByText('Not configured', { exact: true }),
  ).toBeVisible();
  await expect(
    catalog.getByRole('button', { name: 'Apply sample catalog' }),
  ).toHaveCount(0);
  const sample = await request.post('/api/categories/sample', {
    data: { trainId },
  });
  expect(sample.ok(), await sample.text()).toBe(true);
  await reload();
  await expect(row(feature)).toContainText('Feature dev.');
  const featureActions = row(feature).getByRole('button', {
    name: `Actions for ${feature}`,
  });
  await featureActions.focus();
  await featureActions.press('ArrowDown');
  const featureMenu = row(feature).getByRole('menu');
  const featureArchive = featureMenu.getByRole('menuitem', { name: 'Archive' });
  const featureOptions = featureMenu.getByRole('menuitem');
  await expect(featureOptions).toHaveCount(2);
  await expect(featureOptions.nth(0)).toHaveAccessibleName('Edit');
  await expect(featureOptions.nth(1)).toHaveAccessibleName('Archive');
  await expect(featureArchive).toBeDisabled();
  await expect(featureArchive).toHaveAccessibleDescription(
    'Used for Feature work: give that to another category first',
  );
  await expect(
    featureMenu.getByRole('menuitem', { name: 'Edit' }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(featureArchive).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(featureMenu).toBeHidden();
  await expect(featureActions).toBeFocused();
  await featureActions.click();
  await expect(featureMenu).toBeVisible();
  await page
    .getByRole('heading', { name: 'Work categories', exact: true })
    .click();
  await expect(featureMenu).toBeHidden();
  await expect(
    region(page, 'Development').locator('[role="group"]'),
  ).toHaveCount(5);
  await expect(region(page, 'Overhead').locator('[role="group"]')).toHaveCount(
    2,
  );
  const invalidCreation = await add('Extra development', 'Standard', '3');
  await expect(invalidCreation.getByRole('alert')).toContainText(
    'Use the ART defaults table to rebalance them together.',
  );
  await invalidCreation.getByLabel('Capacity allocation').fill('0');
  await invalidCreation
    .getByRole('button', { name: 'Create category' })
    .click();
  await expect(invalidCreation).toBeHidden();
  await expect(artDefault('Extra development')).toHaveValue('0');
  await recordAction('Extra development', 'Edit');
  const extraEditor = page.getByRole('form', {
    name: 'Edit Extra development',
  });
  const extraAllocation = extraEditor.getByLabel('Capacity allocation');
  await expect(extraAllocation).toHaveValue('0');
  await extraAllocation.fill('3');
  await extraEditor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(extraEditor.getByRole('alert')).toContainText(
    'Use the ART defaults table to rebalance them together.',
  );
  await extraEditor
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(artDefault('Extra development')).toHaveValue('0');

  await recordAction('SW maintenance (bugs)', 'Edit');
  const editor = page.getByRole('form', {
    name: 'Edit SW maintenance (bugs)',
    exact: true,
  });
  await editor.getByLabel('Name', { exact: true }).fill('Bugs & Support');
  await editor.getByLabel('Custom colour').fill('#BF3535');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row('Bugs & Support')).toBeVisible();
  await reload();
  await recordAction('Bugs & Support', 'Edit');
  const savedEditor = page.getByRole('form', {
    name: 'Edit Bugs & Support',
    exact: true,
  });
  await expect(savedEditor.getByRole('radio', { name: 'Bugs' })).toBeChecked();
  await expect(savedEditor.getByLabel('Custom colour')).toHaveValue('#bf3535');
  await savedEditor
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  const duplicate = await add('Second Bugs', 'Bugs');
  await expect(duplicate.getByRole('alert')).toContainText(
    'already has an active',
  );
  await duplicate.getByRole('button', { name: 'Cancel', exact: true }).click();

  const reorder = catalog.getByRole('button', { name: 'Reorder' });
  await reorder.click();
  await row('Bugs & Support')
    .getByRole('button', { name: 'Move up', exact: true })
    .click();
  await expect(
    region(page, 'Development').getByRole('group').first(),
  ).toHaveAccessibleName('Bugs & Support');
  await reload();
  await expect(
    region(page, 'Development').getByRole('group').first(),
  ).toHaveAccessibleName('Bugs & Support');
  await page.getByLabel('ART', { exact: true }).selectOption(otherId);
  await expect(
    catalog.getByText('No work categories configured for this ART.'),
  ).toBeVisible();
  await expect(row('Bugs & Support')).toHaveCount(0);
  await page.getByLabel('ART', { exact: true }).selectOption(trainId);

  await artDefault(feature).fill('44');
  await expect(
    catalog.getByText('95% — must total 100%', { exact: true }),
  ).toBeVisible();
  await expect(saveDefaults).toBeDisabled();
  await reload();
  await expect(artDefault(feature)).toHaveValue('49');
  await artDefault(feature).fill('44');
  await artDefault(debt).fill('12');
  const [savedDefaults] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/categories/defaults') &&
        response.request().method() === 'PUT',
    ),
    saveDefaults.click(),
  ]);
  expect(savedDefaults.ok()).toBe(true);
  await reload();
  await expect(artDefault(feature)).toHaveValue('44');
  await expect(artDefault(debt)).toHaveValue('12');
  await recordAction(debt, 'Archive');
  const archive = page.getByRole('dialog', { name: `Archive ${debt}?` });
  await expect(archive).toContainText(
    'Its 12% default is freed up, so the Development total drops to 88%',
  );
  await archive.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(
    catalog.getByText('88% — must total 100%', { exact: true }),
  ).toBeVisible();
  await reload();
  await expect(row(debt)).toHaveCount(0);
  await catalog.getByLabel('Show archived', { exact: true }).check();
  await recordAction(debt, 'Reactivate');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Reactivate', exact: true })
    .click();
  await expect(catalog.getByText('100%', { exact: true })).toBeVisible();
  await recordAction('Extra development', 'Archive');
  await page
    .getByRole('dialog', { name: 'Archive Extra development?' })
    .getByRole('button', { name: 'Archive', exact: true })
    .click();
  await expect(row('Extra development')).toContainText('Archived');
  await recordAction('Extra development', 'Delete');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Confirm delete', exact: true })
    .click();
  await expect(row('Extra development')).toHaveCount(0);
  await reload();
  await expect(row('Extra development')).toHaveCount(0);
  await expect(artDefault(debt)).toHaveValue('12');
  await artDefault(feature).fill('49');
  await artDefault(debt).fill('7');
  await saveDefaults.click();

  await expect(artDefault(feature)).toHaveValue('49');
  const { violations } = await new AxeBuilder({ page })
    .include('main')
    .analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
  expect(external).toEqual([]);
});
