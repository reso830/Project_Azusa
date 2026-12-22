import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Locator } from '@playwright/test';
import {
  openRegistry,
  registryPost,
  seedRegistry,
} from '../support/registry-browser-fixture';
import {
  capacityBrowserIds as ids,
  setCapacityFixtureActive,
} from '../support/capacity-browser-fixture';

test.use({ hasTouch: true, actionTimeout: 15000 });
test.beforeEach(() => test.setTimeout(120000));

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
    [],
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test('account entry, keyboard discovery, aliases and older names', async ({
  page,
}) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.locator('#azusa-navigation')).toBeVisible();
  await expect(
    page.locator('#azusa-navigation').getByText('Glossary'),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Account menu/ }).click();
  await expect(
    page
      .getByRole('menuitem')
      .filter({ hasText: /^(Settings|Glossary|About)$/ }),
  ).toHaveText(['Settings', 'Glossary', 'About']);
  await page.getByRole('menuitem', { name: 'Glossary' }).press('Enter');
  const title = page.locator('#term-title');
  // First navigation can compile the route on the shared development server.
  await expect(title).toHaveText('Welcome to the Glossary', { timeout: 25000 });
  const terms = page.getByRole('region', { name: 'Terms', exact: true });
  await expect(terms.locator('[aria-current=true]')).toHaveCount(0);
  const search = page.getByRole('searchbox', { name: /Search terms/ });
  await search.fill('Iteration');
  await terms.getByText('See Sprint', { exact: true }).click();
  await expect(title).toHaveText('Sprint');
  for (const [old, name] of [
    ['Overhead Reserve', 'Overhead Deduction'],
    ['Say/Do', 'Sprint Predictability'],
  ] as const) {
    await search.fill(old);
    await terms.getByText('Older name: ' + old).click();
    await expect(title).toHaveText(name);
    await expect(page.locator('article footer')).toContainText(old);
  }
  await search.fill('EEv1');
  await expect(terms.getByRole('status')).toContainText('No terms match');
  await terms.getByRole('button', { name: 'Reset filters' }).press('Enter');
  await expect(search).toBeFocused();
  await page.keyboard.type('Feature Key');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^All terms/ })).toBeFocused();
  const featureKey = terms.getByRole('button', { name: /^Feature Key/ });
  const filterCount = await page
    .getByRole('navigation', { name: 'Glossary categories' })
    .getByRole('button')
    .count();
  for (let i = 0; i < filterCount; i++) await page.keyboard.press('Tab');
  await expect(featureKey).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Feature Key');
  await expect(page.getByRole('article')).toBeFocused();
});

test('fresh links, local formulas, copy and native history', async ({
  page,
  context,
  baseURL,
}) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== baseURL)
      external.push(r.url());
  });
  const title = page.locator('#term-title');
  const article = page.getByRole('article');
  await page.goto('/glossary#normalized-velocity');
  await expect(title).toHaveText('Normalized Velocity');
  await page.reload();
  await expect(title).toHaveText('Normalized Velocity');
  await expect(article.locator('.katex math')).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  expect(external).toEqual([]);
  const future = article.getByText(/· Future$/);
  expect(await future.count()).toBeGreaterThan(0);
  expect(
    await future.evaluateAll((nodes) =>
      nodes.every((n) => n.matches('span') && !n.closest('a,button')),
    ),
  ).toBe(true);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const copy = article.getByRole('button', { name: 'Copy link to this term' });
  await copy.click();
  await expect(article.getByRole('status')).toHaveText('Link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    baseURL + '/glossary#normalized-velocity',
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    }),
  );
  await copy.click();
  await expect(article.getByRole('status')).toContainText('Copy unavailable');
  await article.getByRole('button', { name: 'Velocity', exact: true }).click();
  await expect(title).toHaveText('Velocity');
  await page.goBack();
  await expect(title).toHaveText('Normalized Velocity');
  await article.getByRole('link', { name: /Capacity planner/ }).click();
  await expect(page).toHaveURL(/\/capacity/, { timeout: 25000 });
  await page.goto('/glossary#iteration');
  await expect(page).toHaveURL(/#sprint$/);
  await expect(title).toHaveText('Sprint');
  await page.goto('/glossary#unknown-term');
  await expect(title).toHaveText('Term not found');
  await expect(page).toHaveURL(/#unknown-term$/);
  await page.getByRole('button', { name: 'Back to Glossary' }).click();
  await expect(page).toHaveURL(/\/glossary$/);
  await expect(title).toHaveText('Welcome to the Glossary');
  await page.goBack();
  await expect(title).toHaveText('Term not found');
  await page.goBack();
  await expect(title).toHaveText('Sprint');
  await page.goBack();
  await expect(page).toHaveURL(/\/capacity/);
  await page.goForward();
  await expect(title).toHaveText('Sprint');
  await page.goForward();
  await expect(title).toHaveText('Term not found');
  await page.goForward();
  await expect(title).toHaveText('Welcome to the Glossary');
});

test('settled registry vocabulary, composed filters and independent Feature sizing', async ({
  page,
}) => {
  await page.goto('/glossary');
  const article = page.getByRole('article');
  const nav = page.getByRole('navigation', { name: 'Glossary categories' });
  const search = nav.getByRole('searchbox');
  const terms = page.getByRole('region', { name: 'Terms', exact: true });
  for (const name of ['Work Items', 'Azusa', 'Settled'])
    await nav.getByRole('button', { name: new RegExp('^' + name) }).click();
  for (const name of [
    'Projects & Features',
    'Owning Team',
    'Participating Teams',
    'Feature Key',
    'Estimate History',
    'Current High-Level Estimate',
    'High-Level Estimate',
  ]) {
    await search.fill(name);
    await terms.getByText(name, { exact: true }).click();
    await expect(
      article.getByRole('heading', { name, exact: true }),
    ).toBeVisible();
    if (name === 'Estimate History')
      await expect(article).toContainText('only the latest may be edited');
    if (name === 'Projects & Features')
      await expect(
        article.getByRole('link', { name: /Projects & features/ }),
      ).toHaveAttribute('href', '/projects');
  }
  for (const name of ['Planned SP', 'Committed SP', 'Completed SP']) {
    await article.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('#term-title')).toHaveText(name);
    await expect(search).toHaveValue('High-Level Estimate');
    await expect(nav.locator('[aria-pressed=true]')).toHaveCount(3);
    await expect(article.getByText(/outside your current/)).toBeVisible();
  }
  await page.goBack();
  await expect(page.locator('#term-title')).toHaveText('Committed SP');
  await page.goForward();
  await expect(page.locator('#term-title')).toHaveText('Completed SP');
  await expect(search).toHaveValue('High-Level Estimate');
});

async function keyboardCard(page: Page, trigger: Locator, id: string) {
  await trigger.focus();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  const link = page.getByRole('link', { name: 'Open in Glossary' });
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute('href', '/glossary#' + id);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
}

test('registry help works in both dialogs and links from the table', async ({
  page,
  request,
}) => {
  const fixture = await seedRegistry(request, 'Glossary');
  try {
    const { project } = await registryPost(request, 'projects', {
      trainId: fixture.artId,
      name: 'Help project',
      color: '#4A7FD4',
    });
    await registryPost(request, 'features', {
      projectId: project.id,
      owningTeamId: fixture.teamId,
      piId: fixture.piId,
      name: 'Help feature',
      colorToken: 'sand',
    });
    await openRegistry(page, fixture);
    await page
      .getByRole('region', { name: 'Projects', exact: true })
      .getByRole('button', { name: /Help project/ })
      .click();
    await keyboardCard(
      page,
      page.getByRole('button', { name: 'Teams', exact: true }),
      'participating-teams',
    );
    await page.getByLabel('New', { exact: true }).click();
    await page
      .getByRole('button', { name: 'New feature', exact: true })
      .click();
    const dialog = page.getByRole('dialog');
    const key = dialog.getByRole('button', { name: 'Key', exact: true });
    await keyboardCard(page, key, 'feature-key');
    await expect(
      dialog.getByRole('textbox', { name: 'Key', exact: true }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await page
      .getByRole('button', { name: 'Help feature', exact: true })
      .click();
    await keyboardCard(
      page,
      dialog.getByRole('button', { name: 'High-Level Estimate', exact: true }),
      'current-high-level-estimate',
    );
    await keyboardCard(
      page,
      dialog.getByRole('button', { name: 'Estimate History', exact: true }),
      'estimate-history',
    );
    await keyboardCard(page, key, 'feature-key');
    await expect(
      dialog.getByRole('textbox', { name: 'Key', exact: true }),
    ).toBeVisible();
    await key.press('Space');
    await expect(
      dialog.getByRole('link', { name: 'Open in Glossary' }),
    ).toBeVisible();
    await accessible(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page
      .getByRole('button', { name: 'High-Level Estimate', exact: true })
      .hover();
    const link = page.getByRole('link', { name: 'Open in Glossary' });
    await link.hover();
    await link.click();
    await expect(page).toHaveURL(/#high-level-estimate$/);
    await expect(page.locator('#term-title')).toHaveText('High-Level Estimate');
  } finally {
    await fixture.dispose(request);
  }
});

test('capacity help handles touch, keyboard and pointer without changing KPI values', async ({
  page,
  request,
}) => {
  await setCapacityFixtureActive(request, true);
  try {
    await page.goto('/capacity?teamId=' + ids.team + '&piId=' + ids.pi);
    const kpis = page.getByRole('main');
    await expect(
      kpis.getByRole('button', { name: 'Forecast SP', exact: true }),
    ).toBeVisible();
    const before = await kpis.innerText();
    const velocity = kpis.getByRole('button', {
      name: 'PI velocity',
      exact: true,
    });
    await velocity.tap();
    const panel = page.getByRole('region', { name: /glossary definition/ });
    await expect(panel.locator('math')).toHaveCount(1);
    await velocity.tap();
    await expect(panel).toBeHidden();
    await velocity.tap();
    await expect(panel).toBeVisible();
    await page.getByRole('heading', { name: 'Capacity planner' }).tap();
    await expect(panel).toBeHidden();
    for (const label of [
      'Planned SP',
      'Team dev days',
      'PI velocity',
      'Forecast SP',
    ]) {
      await keyboardCard(
        page,
        kpis.getByRole('button', { name: label, exact: true }),
        label === 'Team dev days'
          ? 'development-capacity'
          : label === 'PI velocity'
            ? 'normalized-velocity'
            : label.toLowerCase().replaceAll(' ', '-'),
      );
    }
    await velocity.hover();
    await panel.hover();
    await expect(panel).toContainText('Normalized Velocity · NV');
    await accessible(page);
    await page.mouse.move(1, 1);
    await expect(panel).toBeHidden();
    await expect(kpis.getByText('ⓘ')).toHaveCount(0);
    expect(await kpis.innerText()).toBe(before);
  } finally {
    await setCapacityFixtureActive(request, false);
  }
});

for (const width of [1440, 1024, 768])
  test('accessible glossary at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/glossary#normalized-velocity');
    await expect(page.locator('#term-title')).toHaveText('Normalized Velocity');
    await accessible(page);
    await page.getByRole('searchbox', { name: /Search terms/ }).fill('EEv1');
    await expect(
      page.getByRole('button', { name: 'Reset filters' }),
    ).toBeVisible();
    await accessible(page);
  });
