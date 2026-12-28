import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export async function accessible(page: Page) {
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map((v) => [
        v.id,
        v.nodes.map((n) => [n.target, n.failureSummary]),
      ]),
      'axe at ' + width,
    ).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
