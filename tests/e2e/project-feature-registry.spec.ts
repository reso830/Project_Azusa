import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';
import type { RegistryView } from '../../src/domain/registry/read-models';

const cleanup: string[] = [];
test.use({ actionTimeout: 15_000 });
const artIds: string[] = [];
let artId: string;
let otherArtId: string;
let teamId: string;
let otherTeamId: string;
let piId: string;
let otherPiId: string;
let sprintId: string;

async function createOrganizationRecord(
  request: APIRequestContext,
  path: string,
  data: object,
  resource = path,
) {
  const response = await request.post(`/api/organization/${path}`, { data });
  expect(response.ok(), await response.text()).toBe(true);
  const { id } = (await response.json()) as { id: string };
  cleanup.unshift(`/api/organization/${resource}/${id}`);
  if (path === 'trains') artIds.push(id);
  return id;
}

test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000);
  const suffix = crypto.randomUUID().slice(0, 6);
  artId = await createOrganizationRecord(request, 'trains', {
    name: `Z Registry ${suffix}`,
  });
  otherArtId = await createOrganizationRecord(request, 'trains', {
    name: `A Registry ${suffix}`,
  });
  teamId = await createOrganizationRecord(request, 'teams', {
    name: 'Registry Palawan',
    trainId: artId,
  });
  otherTeamId = await createOrganizationRecord(request, 'teams', {
    name: 'Registry Cebu',
    trainId: artId,
  });
  piId = await createOrganizationRecord(request, 'pis', {
    name: 'Registry PI 1',
    trainId: artId,
    startDate: '2029-01-01',
    endDate: '2029-01-26',
  });
  otherPiId = await createOrganizationRecord(request, 'pis', {
    name: 'Registry PI 2',
    trainId: artId,
    startDate: '2029-01-29',
    endDate: '2029-02-23',
  });
  sprintId = await createOrganizationRecord(
    request,
    `pis/${piId}/iterations`,
    {
      name: 'Registry Sprint',
      kind: 'development',
      startDate: '2029-01-01',
      endDate: '2029-01-12',
    },
    'iterations',
  );
});

test.afterAll(async ({ request }) => {
  test.setTimeout(90_000);
  for (const id of artIds) {
    const response = await request.get(`/api/registry?trainId=${id}`);
    expect(response.ok(), await response.text()).toBe(true);
    const view = (await response.json()) as RegistryView;
    for (const feature of view.features) {
      const removed = await request.delete(
        `/api/registry/features/${feature.id}`,
      );
      expect(removed.ok(), await removed.text()).toBe(true);
    }
    for (const project of view.projects) {
      const removed = await request.delete(
        `/api/registry/projects/${project.id}`,
      );
      expect(removed.ok(), await removed.text()).toBe(true);
    }
  }
  for (const path of cleanup) {
    const removed = await request.delete(path);
    expect(removed.ok(), await removed.text()).toBe(true);
  }
});

const timeout = { timeout: 25_000 };

test('manages Projects, Features and estimates while preserving the global context', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const view = (await (
    await request.get('/api/registry')
  ).json()) as RegistryView;
  expect(view.selectedTrainId).not.toBe(artId);
  await page.addInitScript(
    (selection) => {
      localStorage.setItem(
        'azusa:active-context:v1',
        JSON.stringify(selection),
      );
    },
    { trainId: artId, teamId, piId, iterationId: sprintId, explicit: true },
  );
  await page.goto('/projects');
  const art = page.getByLabel('ART', { exact: true });
  const header = page.getByRole('navigation', { name: 'Context' });
  await expect(art).toHaveValue(artId, timeout);
  await expect(
    header.getByRole('button', { name: /Registry Palawan/ }),
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: /Registry PI 1/ }),
  ).toBeVisible();
  const storedSprint = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('azusa:active-context:v1') ?? '{}')
          .iterationId,
    );
  await expect.poll(storedSprint).toBe(sprintId);
  const headerBefore = await header.innerText();
  await art.selectOption(otherArtId);
  await expect(
    page.getByText('No Projects in this ART yet.', { exact: false }),
  ).toBeVisible();
  await expect(header).toHaveText(headerBefore, { useInnerText: true });
  await expect.poll(storedSprint).toBe(sprintId);
  await expect(page).toHaveURL(/\/projects$/);

  await page.goto('/pi-brief');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page
    .getByRole('link', { name: 'Projects & features', exact: true })
    .click();
  await expect(art).toHaveValue(artId, timeout);
  const projectPanel = page.getByRole('region', {
    name: 'Projects',
    exact: true,
  });
  const featurePanel = page.getByRole('region', {
    name: 'Features',
    exact: true,
  });
  const dialog = page.getByRole('dialog');

  const createProject = projectPanel.getByRole('button', {
    name: 'Create Project',
  });
  await createProject.click();
  await expect(dialog.getByLabel('Name', { exact: true })).toBeFocused();
  await dialog.getByLabel('Name', { exact: true }).fill('Saved Payments');
  await dialog
    .getByLabel('Description (optional)', { exact: true })
    .fill('Owned by two Teams');
  const presets = dialog.getByRole('radiogroup', {
    name: 'Project colour presets',
  });
  await expect
    .soft(presets.getByRole('radio', { name: /^[A-Z][a-z]+(?: [a-z]+)*$/ }))
    .toHaveCount(10, { timeout: 1_000 });
  const seaGreen = presets.getByRole('radio', {
    name: 'Sea green',
    exact: true,
  });
  await seaGreen.click();
  await expect(seaGreen).toHaveAttribute('aria-checked', 'true');
  const [createdProject] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/registry/projects',
      timeout,
    ),
    dialog.getByRole('button', { name: 'Create Project' }).click(),
  ]);
  expect(createdProject.ok(), await createdProject.text()).toBe(true);
  await expect(dialog).toHaveCount(0, timeout);
  await expect.soft(createProject).toBeFocused({ timeout: 1_000 });
  await expect(
    projectPanel.getByText('0 Features', { exact: true }),
  ).toBeVisible(timeout);
  await projectPanel
    .getByRole('button', { name: 'Edit Project Saved Payments' })
    .click();
  await dialog.getByLabel('Name', { exact: true }).fill('Saved Cards');
  await dialog.getByLabel('Custom colour', { exact: true }).fill('#123456');
  await dialog
    .getByRole('button', { name: 'Save Project', exact: true })
    .click();
  await expect(dialog).toHaveCount(0, timeout);
  await projectPanel
    .getByRole('button', { name: /Saved Cards.*0 Features/ })
    .click();

  async function addFeature(
    title: string,
    owner: string,
    pi: string,
    key?: string,
  ) {
    await featurePanel.getByRole('button', { name: 'Create Feature' }).click();
    await expect(
      dialog.getByRole('radio', { name: 'sky', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await dialog.getByLabel('Owning Team', { exact: true }).selectOption(owner);
    await dialog.getByLabel('PI', { exact: true }).selectOption(pi);
    await dialog.getByLabel('Title', { exact: true }).fill(title);
    if (key) {
      await dialog.getByLabel(/^Feature key/).fill(key);
      await dialog.getByLabel('Initial High-Level Estimate').check();
      await dialog.getByLabel('Estimate value').fill('3');
    }
    await dialog
      .getByRole('button', { name: 'Create Feature', exact: true })
      .click();
    await expect(dialog).toHaveCount(0, timeout);
    await expect(featurePanel.getByText(title, { exact: true })).toBeVisible(
      timeout,
    );
  }
  await addFeature('Tokenization', teamId, piId);
  await addFeature('Payment vault', otherTeamId, otherPiId, 'PAY-42');
  await addFeature('Web checkout', otherTeamId, otherPiId);
  await expect(
    projectPanel.getByText('Registry Palawan', { exact: true }),
  ).toBeVisible();
  await expect(
    projectPanel.getByText('Registry Cebu', { exact: true }),
  ).toBeVisible();
  await expect(featurePanel.getByText('F-1', { exact: true })).toBeVisible();
  await expect(featurePanel.getByText('F-2', { exact: true })).toBeVisible();
  await expect(featurePanel.getByText('PAY-42', { exact: true })).toBeVisible();
  await expect(featurePanel.getByText('3 days', { exact: true })).toBeVisible();
  await projectPanel.getByRole('button', { name: 'All projects' }).click();
  await featurePanel.getByLabel('Search Features').fill('vault');
  await expect(
    featurePanel.getByText('Payment vault', { exact: true }),
  ).toBeVisible();
  await featurePanel.getByLabel('Team filter').selectOption(teamId);
  await expect(
    featurePanel.getByText('No Features match these filters.'),
  ).toBeVisible();
  await featurePanel.getByRole('button', { name: 'Reset filters' }).click();
  await featurePanel.getByLabel('PI filter').selectOption(piId);
  await expect(
    featurePanel.getByText('Web checkout', { exact: true }),
  ).toHaveCount(0);
  await featurePanel
    .getByLabel('Project filter')
    .selectOption({ label: 'Saved Cards' });
  await featurePanel
    .getByRole('button', { name: 'Inspect & Edit F-1', exact: true })
    .click();
  await dialog.getByLabel('Feature key', { exact: true }).fill('F-1A');
  const colour = dialog.getByRole('radio', { name: 'sky', exact: true });
  await colour.press('ArrowRight');
  await expect(
    dialog.getByRole('radio', { name: 'aqua', exact: true }),
  ).toHaveAttribute('aria-checked', 'true');
  await dialog.getByRole('button', { name: 'Save Feature' }).click();
  await expect(dialog.getByText('Feature saved.')).toBeVisible();
  const estimate = dialog.getByRole('form', { name: 'Add Estimate Revision' });
  const history = dialog.getByRole('region', { name: 'Estimate History' });

  async function revise(value: string, unit: string, note: string) {
    await estimate.getByLabel('Estimate value').fill(value);
    await estimate.getByLabel('Estimate unit').selectOption(unit);
    await estimate.getByLabel('Revision note (optional)').fill(note);
    await estimate
      .getByRole('button', { name: 'Add Estimate Revision' })
      .click();
    await expect(history.getByText(note, { exact: true })).toBeVisible(timeout);
  }
  await revise('15', 'days', 'Initial scope');
  const revision = history
    .getByRole('listitem')
    .filter({ hasText: 'Revision 1' });
  await expect
    .soft(revision)
    .toContainText('Revision 1 15 days', { timeout: 1_000 });
  const revisionBefore = await revision.innerText();
  await revise('4.5', 'weeks', 'Added checkout scope');
  await expect(revision).toHaveText(revisionBefore, { useInnerText: true });
  await expect(history).toContainText('Current High-Level Estimate: 4.5 weeks');
  await expect
    .soft(history.getByRole('listitem').filter({ hasText: 'Revision 2' }))
    .toContainText('Revision 2 4.5 weeks', { timeout: 1_000 });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(art).toHaveValue(artId, timeout);

  async function auditVisibleLayout() {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize()!.width);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
    ).toEqual([]);
  }
  const createFeature = featurePanel.getByRole('button', {
    name: 'Create Feature',
  });
  const inspectFeature = featurePanel.getByRole('button', {
    name: 'Inspect & Edit F-1A',
    exact: true,
  });
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await auditVisibleLayout();

    await createFeature.click();
    const form = dialog.getByRole('form', { name: 'Create Feature' });
    const title = (await form
      .getByLabel('Title', { exact: true })
      .boundingBox())!;
    const formWidth = (await form.boundingBox())!.width;
    for (const label of ['Owning Team', 'PI', 'Target date (optional)']) {
      const field = (await form
        .getByLabel(label, { exact: true })
        .boundingBox())!;
      expect
        .soft(field.width, `${label} at ${width}px`)
        .toBeGreaterThan(formWidth * 0.4);
    }
    const initialEstimate = form.getByLabel('Initial High-Level Estimate');
    expect
      .soft((await initialEstimate.boundingBox())!.x)
      .toBeCloseTo(title.x, 0);
    await initialEstimate.check();
    const estimateValue = (await form
      .getByLabel('Estimate value')
      .boundingBox())!;
    expect.soft(estimateValue.x).toBeCloseTo(title.x, 0);
    expect.soft(estimateValue.width).toBeGreaterThan(formWidth * 0.4);
    await auditVisibleLayout();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect.soft(createFeature).toBeFocused({ timeout: 1_000 });

    await inspectFeature.click();
    await expect(history).toContainText(
      'Current High-Level Estimate: 4.5 weeks',
      timeout,
    );
    await expect(revision).toHaveText(revisionBefore, { useInnerText: true });
    await auditVisibleLayout();
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect.soft(inspectFeature).toBeFocused({ timeout: 1_000 });
  }

  await projectPanel
    .getByRole('button', { name: 'Delete Project Saved Cards' })
    .click();
  await expect(dialog).toContainText('permanent');
  await dialog
    .getByRole('button', { name: 'Delete Project', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText('3 Features', timeout);
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  async function removeFeature(key: string) {
    await featurePanel
      .getByRole('button', { name: `Delete Feature ${key}`, exact: true })
      .click();
    await dialog
      .getByRole('button', { name: 'Delete Feature', exact: true })
      .click();
    await expect(
      featurePanel.getByRole('button', {
        name: `Delete Feature ${key}`,
        exact: true,
      }),
    ).toHaveCount(0, timeout);
  }
  await removeFeature('F-2');
  await projectPanel
    .getByRole('button', { name: /Saved Cards.*2 Features/ })
    .click();
  await addFeature('Replacement', teamId, piId);
  await expect(featurePanel.getByText('F-3', { exact: true })).toBeVisible();
  for (const key of ['F-1A', 'PAY-42', 'F-3']) await removeFeature(key);
  await projectPanel
    .getByRole('button', { name: 'Delete Project Saved Cards' })
    .click();
  await dialog
    .getByRole('button', { name: 'Delete Project', exact: true })
    .click();
  await expect(
    projectPanel.getByText('No Projects in this ART yet.', { exact: false }),
  ).toBeVisible(timeout);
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
  await expect(page.getByText('No active ARTs are available.')).toBeVisible(
    timeout,
  );
  await expect(
    page.getByRole('link', { name: 'Settings › ARTs and teams' }),
  ).toHaveAttribute('href', '/settings/organization/arts-and-teams');
});
