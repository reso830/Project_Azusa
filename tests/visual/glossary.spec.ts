import { expect, test, type Locator, type Page } from '@playwright/test';
import { bounds } from '../support/visual-helpers';
import {
  openRegistry,
  seedRegistry,
  registryPost,
} from '../support/registry-browser-fixture';
import {
  capacityBrowserIds as ids,
  setCapacityFixtureActive,
} from '../support/capacity-browser-fixture';

const widths = [1440, 1024, 768];
const expectFit = async (page: Page) => {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
};
async function checkCard(page: Page, trigger: Locator) {
  await trigger.hover();
  const panel = page.getByRole('region', { name: /glossary definition$/ });
  await expect(panel).toBeVisible();
  await expect(trigger).toHaveCSS('text-decoration-style', 'dotted');
  await expect(trigger).toHaveCSS('cursor', 'help');
  await expect(panel).toHaveCSS('border-radius', '14px');
  const box = await bounds(panel);
  const viewport = page.viewportSize()!;
  expect(box.width).toBe(300);
  expect(box.x).toBeGreaterThanOrEqual(8);
  expect(box.y).toBeGreaterThanOrEqual(8);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - 8);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height - 8);
  await panel.getByRole('link').hover();
  await expectFit(page);
}

test('Board 10 panels and Board 10.1 account entry', async ({ page }, info) => {
  test.setTimeout(150000);
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 1440 ? 1440 : 900 });
    for (const [hash, title] of [
      ['', 'Welcome to the Glossary'],
      ['#normalized-velocity', 'Normalized Velocity'],
      ['#sprint-predictability', 'Sprint Predictability'],
      ['#unknown-term', 'Term not found'],
    ] as const) {
      await page.goto('/glossary' + hash);
      await expect(page.locator('#term-title')).toHaveText(title);
      await page.evaluate(() => document.fonts.ready);
      const nav = page.getByRole('navigation', { name: 'Glossary categories' });
      const list = page.getByRole('region', { name: 'Terms', exact: true });
      const article = page.getByRole('article');
      await expectFit(page);
      for (const part of [nav, list, article])
        expect(
          await part.evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBeLessThanOrEqual(1);
      const a = await bounds(nav),
        b = await bounds(list),
        c = await bounds(article);
      if (width === 1440) {
        expect([a.x, a.width, b.x, b.width, c.x, c.width]).toEqual([
          28, 236, 292, 380, 692, 720,
        ]);
        expect(a.y).toBe(b.y);
        expect(c.y).toBe(b.y);
      } else {
        expect(c.y).toBeGreaterThanOrEqual(b.y + b.height);
        if (width === 768) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
        else expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
      }
      if (hash && hash !== '#unknown-term') {
        const copy = await bounds(
          article.getByRole('button', { name: 'Copy link to this term' }),
        );
        expect(copy.width).toBe(40);
        expect(copy.x + 40).toBe(c.x + c.width - (width === 768 ? 22 : 32));
        await expect(article.locator('math')).toHaveCount(1);
      }
      await page.screenshot({
        fullPage: true,
        path: info.outputPath(width + '-' + title + '.png'),
      });
      if (!hash) {
        await page.getByRole('button', { name: /Account menu/ }).click();
        const entry = page.getByRole('menuitem', { name: 'Glossary' });
        await expect(entry).toHaveAttribute('aria-current', 'page');
        await expect(entry).toHaveCSS('background-color', 'rgb(252, 239, 226)');
        await page.screenshot({
          path: info.outputPath(width + '-profile.png'),
        });
        await page.keyboard.press('Escape');
      }
    }
  }
});

test('Board 10.1 registry cards stay inside the viewport and native dialog', async ({
  page,
  request,
}, info) => {
  test.setTimeout(150000);
  const fixture = await seedRegistry(request, 'Help visual');
  try {
    const { project } = await registryPost(request, 'projects', {
      trainId: fixture.artId,
      name: 'Glossary geometry',
      color: '#4A7FD4',
    });
    await registryPost(request, 'features', {
      projectId: project.id,
      owningTeamId: fixture.teamId,
      piId: fixture.piId,
      name: 'Visual feature',
      colorToken: 'sand',
    });
    await openRegistry(page, fixture);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      const trigger = page.getByRole('button', {
        name: 'High-Level Estimate',
        exact: true,
      });
      await checkCard(page, trigger);
      await expect(
        page
          .getByRole('region', { name: /glossary definition/ })
          .locator('math'),
      ).toHaveCount(0);
      await page.screenshot({ path: info.outputPath(width + '-registry.png') });
      await page.keyboard.press('Escape');
      await page
        .getByRole('button', { name: 'Visual feature', exact: true })
        .click();
      const modal = page.getByRole('dialog', { name: 'Feature details' });
      await checkCard(
        page,
        modal.getByRole('button', { name: 'Key', exact: true }),
      );
      await expect(
        modal.getByRole('link', { name: 'Open in Glossary' }),
      ).toBeVisible();
      await page.screenshot({ path: info.outputPath(width + '-modal.png') });
      await page.keyboard.press('Escape');
      await expect(modal).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden();
    }
  } finally {
    await fixture.dispose(request);
  }
});

test('Board 10.1 capacity formula and bottom edge placement', async ({
  page,
  request,
}, info) => {
  test.setTimeout(120000);
  await setCapacityFixtureActive(request, true);
  try {
    await page.addInitScript(
      (context) =>
        localStorage.setItem(
          'azusa:active-context:v1',
          JSON.stringify(context),
        ),
      { trainId: ids.art, teamId: ids.team, piId: ids.pi, explicit: true },
    );
    await page.goto('/capacity');
    const kpis = page.getByRole('region', { name: 'Capacity summary' });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      const trigger = kpis.getByRole('button', {
        name: 'Normalized velocity',
        exact: true,
      });
      await checkCard(page, trigger);
      await expect(page.locator('[role=region] math')).toHaveCount(1);
      await page.screenshot({ path: info.outputPath(width + '-velocity.png') });
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize({ width: 1440, height: 440 });
    await checkCard(
      page,
      kpis.getByRole('button', { name: 'Forecast SP', exact: true }),
    );
  } finally {
    await setCapacityFixtureActive(request, false);
  }
});
