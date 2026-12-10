import { expect, type Page } from '@playwright/test';
import {
  calendarDates,
  calendarTest as test,
} from '../support/calendar-browser-fixture';
import { bounds, freezeClock, overlaps } from '../support/visual-helpers';

const sections = [
  ['ARTs and teams', '/settings/organization/arts-and-teams'],
  ['Iterations', '/settings/organization/iterations'],
  ['Locations and holidays', '/settings/organization/locations-and-holidays'],
  ['Work categories', '/settings/art/work-categories'],
  ['Planning and capacity', '/settings/team/planning-and-capacity'],
  ['Backup and data', '/settings/app/backup-and-data'],
] as const;

async function fits(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  );
}

for (const width of [1440, 1024, 768]) {
  test(
    'F020 Settings and Calendar geometry at ' + width + 'px',
    async ({ page, calendar }, info) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 1000 });
      await freezeClock(page);
      await page.goto('/calendar?' + calendar.query());
      await page
        .getByRole('button', { name: 'Ana Bautista · ' + calendarDates.first })
        .click();
      const entry = page.getByRole('dialog', { name: 'Add entry' });
      await expect(entry).toBeVisible();
      const dialog = await bounds(entry);
      const from = await bounds(entry.getByLabel('From', { exact: true }));
      const to = await bounds(entry.getByLabel('To', { exact: true }));
      expect(dialog.width).toBe(500);
      expect(dialog.x + dialog.width / 2).toBeCloseTo(width / 2, 0);
      expect(overlaps(from, to)).toBe(false);
      expect(to.x + to.width).toBeLessThan(dialog.x + dialog.width);
      await page.screenshot({ path: info.outputPath('day-off.png') });
      await entry
        .getByRole('button', { name: 'Overtime', exact: true })
        .click();
      await expect(entry.getByText('Planned', { exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath('planned-overtime.png') });
      await page.keyboard.press('Escape');
      await fits(page, width);

      for (const [name, url] of sections) {
        await page.goto(url);
        const nav = page.getByRole('navigation', { name: 'Settings sections' });
        const link = nav.getByRole('link', { name, exact: true });
        await expect(link).toHaveAttribute('aria-current', 'page');
        const heading = page.getByRole('heading', { name, exact: true }).last();
        await expect(heading).toBeVisible();
        expect(overlaps(await bounds(link), await bounds(heading))).toBe(false);
        await fits(page, width);
        await page.screenshot({
          path: info.outputPath(url.split('/').at(-1) + '.png'),
          fullPage: true,
        });
      }
      await expect(
        page.getByRole('region', { name: 'Database' }),
      ).toContainText('Healthy');
      await page.getByRole('button', { name: /Account menu/ }).click();
      const aboutMenu = page.getByRole('menuitem', { name: 'About' });
      await expect(aboutMenu).toBeVisible();
      await page.screenshot({ path: info.outputPath('profile-menu.png') });
      await aboutMenu.click();
      const about = page.getByRole('dialog', { name: 'About', exact: true });
      await expect(
        about.getByRole('button', { name: 'Copy database path' }),
      ).toBeVisible();
      expect((await bounds(about)).width).toBe(548);
      await page.screenshot({ path: info.outputPath('about.png') });
    },
  );

  test(
    'F020 editable allocations and velocity geometry at ' + width + 'px',
    async ({ page, calendar }, info) => {
      test.setTimeout(90_000);
      const { team, pi } = await calendar.read();
      await calendar.send('categories/sample', { trainId: team.trainId });
      await page.setViewportSize({ width, height: 1000 });
      await freezeClock(page);
      await page.goto(
        '/capacity?' + new URLSearchParams({ teamId: team.id, piId: pi.id }),
      );
      const tile = page.getByRole('article', { name: 'Normalized velocity' });
      const edit = tile.getByRole('button', {
        name: 'Edit PI velocity override',
      });
      await edit.click();
      const editor = page.getByRole('form', { name: 'Normalized velocity' });
      const amount = editor.getByLabel('PI velocity override');
      const saveOverride = editor.getByRole('button', {
        name: 'Save PI override',
      });
      await amount.fill('1.05');
      expect(overlaps(await bounds(amount), await bounds(saveOverride))).toBe(
        false,
      );
      await page.screenshot({ path: info.outputPath('velocity-edit.png') });
      await saveOverride.click();
      const reset = tile.getByRole('button', {
        name: 'Reset PI velocity override',
      });
      await expect(reset).toBeEnabled();
      await expect(tile).toHaveCSS('background-color', 'rgb(252, 239, 226)');
      expect(overlaps(await bounds(edit), await bounds(reset))).toBe(false);
      await page
        .getByRole('button', { name: /^Adjust .* allocation,/ })
        .first()
        .click();
      const matrix = page.getByRole('form', { name: 'Edit PI allocation' });
      await expect(
        matrix.getByRole('button', { name: 'Reset to Team defaults' }),
      ).toBeVisible();
      const layout = await bounds(matrix);
      expect(layout.x + layout.width).toBeLessThanOrEqual(width);
      for (const field of await matrix.getByRole('spinbutton').all()) {
        const box = await bounds(field);
        expect(box.x + box.width).toBeLessThan(layout.x + layout.width);
      }
      await fits(page, width);
      await page.screenshot({
        path: info.outputPath('capacity.png'),
        fullPage: true,
      });
    },
  );
}
