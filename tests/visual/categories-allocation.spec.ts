import { expect, test } from '@playwright/test';
import { validateArtDefaultTotals } from '../../src/domain/categories/rules';
import { SAMPLE_CATEGORY_CATALOG } from '../../src/domain/categories/sample-catalog';
import { bounds, overlaps } from '../support/visual-helpers';

for (const width of [1440, 1024, 768]) {
  test(`Work categories geometry at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    // Keep the shared visual database empty for the shell tests.
    const trainId = 'visual-art';
    const recordStatus = 'active' as const;
    const fixture = SAMPLE_CATEGORY_CATALOG.map((category, index) => ({
      ...category,
      id: String(index),
      trainId,
      recordStatus,
      isReferenced: false,
    }));
    for (const [path, json] of [
      ['trains', [{ id: trainId, name: 'Payments ART', recordStatus }]],
    ] as const) {
      await page.route(
        (url) => url.pathname === `/api/organization/${path}`,
        (route) => route.fulfill({ json }),
      );
    }
    let categories: typeof fixture = [];
    const catalogResponse = () => ({
      trainId,
      categories,
      totalCategoryCount: categories.length,
      ...validateArtDefaultTotals(categories),
      driftedAllocations: [],
    });
    let finishLoading = () => {};
    const delayed = new Promise<void>((resolve) => {
      finishLoading = resolve;
    });
    let failOnce = width === 1440;
    await page.route(
      (url) => url.pathname === '/api/categories',
      async (route) => {
        if (
          failOnce &&
          new URL(route.request().url()).searchParams.get('includeArchived') ===
            'true'
        ) {
          failOnce = false;
          await delayed;
          return route.fulfill({
            status: 503,
            json: { error: { message: 'Category catalog unavailable.' } },
          });
        }
        return route.fulfill({ json: catalogResponse() });
      },
    );
    await page.route('**/api/categories/sample', (route) => {
      categories = fixture;
      return route.fulfill({ status: 201, json: catalogResponse() });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/settings/art/work-categories');
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    await expect(
      nav.getByRole('link', { name: 'Work categories' }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[aria-disabled="true"]')).toHaveCount(5);
    await page.getByLabel('ART', { exact: true }).selectOption(trainId);
    const catalog = page.getByRole('region', { name: 'ART Work Categories' });
    if (width === 1440) {
      await catalog.getByLabel('Show archived', { exact: true }).check();
      await expect(
        catalog.getByText('Loading…', { exact: true }),
      ).toBeVisible();
      finishLoading();
      const alert = catalog.getByRole('alert');
      await expect(alert).toContainText('Category catalog unavailable.');
      await alert.getByRole('button', { name: 'Retry' }).click();
      await expect(
        catalog.getByRole('button', { name: 'Apply sample catalog' }),
      ).toBeVisible();
      await catalog.getByLabel('Show archived', { exact: true }).uncheck();
    }
    await expect(
      page.getByRole('button', { name: 'Apply sample catalog' }),
    ).toBeVisible();
    await expect(
      page.getByText('Not configured', { exact: true }).first(),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath('categories-empty.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Apply sample catalog' }).click();
    await expect(catalog.getByText('100% ✓', { exact: true })).toBeVisible();
    expect(overlaps(await bounds(nav), await bounds(catalog))).toBe(false);
    await expect(
      catalog.getByRole('group', { name: 'Training' }),
    ).toBeVisible();
    const header = page.getByRole('banner');
    await expect(header.getByTestId('today-widget')).toHaveCount(0);
    await expect(
      header.getByRole('navigation', { name: 'Context' }),
    ).toHaveCount(0);
    const profile = page.getByRole('button', { name: 'Account menu' });
    await profile.click();
    await expect(
      page.getByRole('menuitem', { name: 'Settings' }),
    ).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(
      page
        .getByRole('navigation', { name: 'Primary navigation' })
        .locator('[aria-current]'),
    ).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const search = page.getByPlaceholder('Search organization…');
    await expect(search).toBeVisible();
    expect(overlaps(await bounds(search), await bounds(profile))).toBe(false);
    await page.keyboard.press('Escape');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({
      path: info.outputPath('categories-populated.png'),
      fullPage: true,
    });
    await catalog.getByRole('button', { name: 'Add Category' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add Category' });
    const palette = dialog.getByRole('group', { name: 'Colour' });
    await expect(palette.getByRole('button')).toHaveCount(10);
    await palette.getByRole('button', { name: 'Sky blue' }).click();
    await expect(
      palette.getByRole('button', { name: 'Sky blue' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(palette.getByRole('button', { name: 'Sky blue' })).toHaveCSS(
      'width',
      '28px',
    );
    await expect(palette.locator('input').last()).toHaveAttribute(
      'type',
      'color',
    );
    await dialog.screenshot({ path: info.outputPath('category-colours.png') });
    const custom = palette.getByLabel('Custom colour');
    await custom.fill('#bf3535');
    await expect(custom.locator('..')).toHaveAttribute('data-selected', 'true');
    await expect(palette.getByRole('button', { pressed: true })).toHaveCount(0);
  });
}
