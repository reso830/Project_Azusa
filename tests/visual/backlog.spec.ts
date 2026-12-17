import { expect, test } from '@playwright/test';
import {
  backlogRow,
  backlogSection,
  openBacklog,
  seedBacklog,
  type BacklogFixture,
} from '../support/backlog-browser-fixture';

let fixture: BacklogFixture;
test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000);
  fixture = await seedBacklog(request, 'Backlog visual');
});
test.afterAll(async ({ request }) => {
  test.setTimeout(120_000);
  await fixture?.cleanup(request);
});

test('Board 5b layout, flags and responsive geometry', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBacklog(page, fixture);
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 920 });
    const row = backlogRow(page, fixture.stretch);
    await expect(row).toBeVisible();
    await expect(row.getByRole('img', { name: 'Stretch' })).toBeVisible();
    await expect(
      row.getByRole('button', { name: fixture.stretch.title }),
    ).toBeVisible();
    const geometry = await row.evaluate((el) => ({
      columns: getComputedStyle(el).gridTemplateColumns.split(' '),
      height: el.getBoundingClientRect().height,
      overflow: document.documentElement.scrollWidth,
      border: getComputedStyle(el).borderTopColor,
    }));
    expect(geometry.height).toBeGreaterThanOrEqual(44);
    expect(geometry.overflow).toBeLessThanOrEqual(width);
    expect(geometry.border).toBe('rgb(243, 239, 233)');
    if (width === 1440) {
      expect(geometry.columns).toHaveLength(8);
      expect(geometry.columns.filter((_, i) => i !== 2)).toEqual([
        '16px',
        '84px',
        '200px',
        '96px',
        '30px',
        '56px',
        '32px',
      ]);
    }
    await expect(backlogSection(page, 'Sprint empty')).toContainText(
      'Nothing here.',
    );
    await page.screenshot({
      path: info.outputPath(`backlog-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    await backlogRow(page, fixture.backlog)
      .getByLabel(`Move ${fixture.backlog.workItemKey}`)
      .click();
    await expect(
      page.getByRole('button', { name: 'Move up', exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`backlog-menu-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    await page.keyboard.press('Escape');
    await backlogSection(page, 'Sprint upcoming')
      .getByRole('button', { name: 'Sprint upcoming' })
      .click();
    await expect(backlogRow(page, fixture.upcoming)).toHaveCount(0);
    await page
      .getByRole('searchbox', { name: 'Search' })
      .fill('Saved card fallback');
    await expect(backlogSection(page, 'Sprint ended')).toContainText(
      'No matching items in this section.',
    );
    await page.screenshot({
      path: info.outputPath(`backlog-filtered-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(backlogRow(page, fixture.endedA)).toBeVisible();
    await backlogSection(page, 'Sprint upcoming')
      .getByRole('button', { name: 'Sprint upcoming' })
      .click();
  }
});
