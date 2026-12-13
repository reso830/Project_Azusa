import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { capacityBrowserIds as ids } from '../support/capacity-browser-fixture';
import { requestJson } from '../support/calendar-browser-fixture';
import {
  bindMember,
  preferencesTest as test,
} from '../support/preferences-browser-fixture';
import { bounds, overlaps } from '../support/visual-helpers';

async function audit(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
  await expect(page).toHaveTitle(/ · Azusa$/);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}

for (const width of [1440, 1024, 768]) {
  test(`Preferences geometry and accessibility at ${width}px`, async ({
    page,
    request,
    people,
  }, info) => {
    test.setTimeout(120_000);
    await bindMember(request, people.sam);
    await requestJson(
      request,
      'preferences',
      {
        memberId: people.sam,
        defaultTeamId: ids.team,
        additionalTimeZones: ['Asia/Kolkata', 'America/Chicago'],
      },
      'PATCH',
    );
    await page.setViewportSize({ width, height: 1000 });
    await page.clock.setFixedTime(new Date('2026-12-07T04:39:00Z'));

    await page.goto('/preferences');
    await expect(page).toHaveURL('/preferences/profile');
    await expect(page).toHaveTitle('Preferences · Azusa');
    await page.evaluate(() => document.fonts.ready);
    const nav = page.getByRole('navigation', { name: 'Preferences sections' });
    await expect(nav.getByRole('heading', { level: 1 })).toHaveCSS(
      'font-weight',
      '700',
    );
    await expect(
      page.getByRole('heading', { name: 'Profile', level: 2 }),
    ).toHaveCSS('font-weight', '700');
    await expect(page.getByRole('textbox', { name: 'Initials' })).toHaveCSS(
      'font-family',
      /IBM Plex Mono/,
    );
    await expect(nav.getByRole('link', { name: 'Profile' })).toHaveCSS(
      'background-color',
      'rgb(242, 166, 90)',
    );
    if (width === 1440) expect((await bounds(nav)).width).toBe(236);
    await expect(page.getByTestId('today-widget')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Context' })).toHaveCount(
      0,
    );
    const avatar = page.getByTestId('avatar-preview');
    await expect(avatar).toHaveText('SM');
    expect(await bounds(avatar)).toMatchObject({ width: 64, height: 64 });
    const swatches = page
      .getByRole('radiogroup', { name: 'Avatar colour' })
      .getByRole('radio');
    await expect(swatches).toHaveCount(10);
    for (const swatch of await swatches.all()) {
      expect(await bounds(swatch)).toMatchObject({ width: 28, height: 28 });
      await expect(swatch.locator('..')).toHaveCSS('border-radius', '8px');
    }
    await expect(page.getByLabel('Custom colour')).toHaveAttribute(
      'type',
      'color',
    );
    await audit(page);
    await page.screenshot({ path: info.outputPath('profile.png') });

    const account = page.getByRole('button', {
      name: 'Account menu for Sam Morales',
    });
    await account.click();
    const menu = page.getByRole('menu', { name: 'Account', exact: true });
    await expect(menu).toContainText('Scrum Master · Palawan');
    await expect(
      menu.getByRole('menuitem', { name: /Sign out/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    if (width === 1440) {
      const glossary = menu.getByRole('menuitem', { name: 'Glossary' });
      expect((await bounds(glossary)).height).toBe(36);
      expect((await bounds(menu)).height).toBe(316);
    }
    await expect(menu.getByRole('menuitem', { name: 'Preferences' })).toHaveCSS(
      'background-color',
      'rgb(252, 239, 226)',
    );
    await page.screenshot({ path: info.outputPath('profile-menu.png') });
    await page.keyboard.press('Escape');

    await nav.getByRole('link', { name: 'Time and calendar' }).click();
    await expect(
      page.getByRole('heading', { name: 'Time and calendar', level: 2 }),
    ).toHaveCSS('font-weight', '700');
    const homeZone = page.getByRole('button', {
      name: /^Select your time zone:/,
    });
    await expect(homeZone).toContainText('UTC+08:00 · Asia · Manila');
    const preview = page.getByRole('region', { name: 'Today widget preview' });
    await expect(preview.locator('time').first()).toHaveText('1239h');
    await expect(
      page.getByRole('table', { name: 'Mini-calendar preview' }),
    ).toHaveCount(0);
    await audit(page);
    await page.screenshot({
      path: info.outputPath('time-and-calendar.png'),
      fullPage: true,
    });
    await homeZone.click();
    await expect(
      page.getByRole('combobox', { name: 'Search time zones' }),
    ).toBeFocused();
    await audit(page);
    await page.screenshot({ path: info.outputPath('time-zone-dropdown.png') });
    await page.keyboard.press('Escape');
    await nav.getByRole('link', { name: 'Start-up' }).click();
    await expect(
      page.getByRole('heading', { name: 'Start-up', level: 2 }),
    ).toHaveCSS('font-weight', '700');
    await expect(page.getByLabel('Team', { exact: true })).toHaveValue(
      ids.team,
    );
    await audit(page);
    await page.screenshot({ path: info.outputPath('start-up.png') });

    await page.goto(`/capacity?teamId=${ids.team}&piId=${ids.pi}`);
    await expect(page).toHaveTitle('Capacity planner · Azusa');
    const widget = page.getByTestId('today-widget');
    const clocks = widget.locator('time');
    await expect(clocks).toHaveCount(3);
    await expect(clocks.first()).toHaveCSS('color', 'rgb(166, 83, 7)');
    const search = page.getByRole('button', { name: 'Search', exact: true });
    for (const clock of await clocks.all()) {
      expect(overlaps(await bounds(clock), await bounds(search))).toBe(false);
      expect(overlaps(await bounds(clock), await bounds(account))).toBe(false);
      expect(
        overlaps(
          await bounds(clock),
          await bounds(page.getByRole('navigation', { name: 'Context' })),
        ),
      ).toBe(false);
    }
    await expect(clocks.nth(1)).toHaveCSS('color', 'rgb(26, 27, 34)');
    await expect(clocks.nth(2)).toHaveCSS('color', 'rgb(26, 27, 34)');
    await audit(page);
    await page.screenshot({ path: info.outputPath('three-clock-header.png') });
  });
}
