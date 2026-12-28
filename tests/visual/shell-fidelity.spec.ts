import { test, expect } from '@playwright/test';
import {
  freezeClock,
  bounds,
  overlaps,
  rgbToHex,
} from '../support/visual-helpers';
import { destinations } from '../../src/ui/shell/nav-config';
import {
  kumikoIcons,
  type KumikoIconName,
} from '../../src/ui/icons/kumiko-icons';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { KumikoIcon } from '../../src/ui/icons/KumikoIcon';

for (const width of [1440, 1024, 768]) {
  test(`Phase 05 About, Planning and capacity, and Backup and data at ${width}px`, async ({
    page,
    context,
  }, info) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 950 });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const teamId = '00000000-0000-4000-8000-000000000005';
    const trainId = '00000000-0000-4000-8000-000000000006';
    const recordStatus = 'active';
    const checkedAt = '2027-02-04T01:00:00.000Z';
    const databasePath = '/local/azusa/data/db';
    const backup = {
      backupId: 'backup-20270204-0900-auto',
      createdAt: checkedAt,
      kind: 'automatic',
      totalBytes: 4096,
      fileCount: 11,
    };
    const manual = {
      ...backup,
      backupId: 'backup-20270203-0900-manual',
      createdAt: '2027-02-03T01:00:00.000Z',
      kind: 'manual',
    };
    let health: 'healthy' | 'problem_found' = 'healthy';
    let empty = false;
    let team = {
      id: teamId,
      trainId,
      trainName: 'Payments ART',
      name: 'Palawan',
      recordStatus,
      planningStyle: 'distributed',
      hoursPerDay: 8,
      dailyStandupMinutes: 15,
      velocityRollingWindow: 4,
      seedNormalizedVelocity: 0.9,
      deductionMode: 'fixed_hours',
    };
    const overheadDefaults = [
      {
        categoryId: 'training',
        color: '#00B0F0',
        shortLabel: 'TR',
        categoryName: 'Training',
        fixedHoursValue: 4,
        percentValue: 5,
      },
    ];
    const allocationDefaults = {
      rows: [
        {
          categoryId: 'feature',
          categoryName: 'Feature development',
          artDefaultPct: 100,
          teamOverridePct: null,
          effectivePct: 100,
          color: '#2E8B57',
        },
      ],
      effectiveTotalPct: 100,
      isValid: true,
      hasDrift: false,
    };
    await page.route('**/api/about', (route) =>
      route.fulfill({
        json: {
          appVersion: '0.5.1',
          buildId: 'visual-check',
          tagline: 'SAFe planning for Scrum Masters',
          databasePath,
          lastBackup: backup,
        },
      }),
    );
    await page.route('**/api/organization/trains?*', (route) =>
      route.fulfill({
        json: [{ id: trainId, name: 'Payments ART', recordStatus }],
      }),
    );
    await page.route('**/api/organization/teams?*', (route) =>
      route.fulfill({ json: [team] }),
    );
    await page.route(
      (url) => url.pathname === '/api/settings/team-defaults',
      (route) => {
        if (route.request().method() === 'PATCH') {
          const payload = route.request().postDataJSON();
          team = { ...team, deductionMode: payload.deductionMode };
        }
        return route.fulfill({
          json: { team, overheadDefaults, allocationDefaults },
        });
      },
    );
    await page.route('**/api/settings/backup-data', (route) =>
      route.fulfill({
        json: {
          database: {
            status: health,
            location: databasePath,
            schemaVersion: '0006_sprint_archive',
            lastCheckedAt: checkedAt,
            issue:
              health === 'problem_found'
                ? 'Database integrity check failed.'
                : null,
            nextSteps:
              health === 'problem_found' ? 'Restore a verified backup.' : null,
          },
          backupDirectory: '/local/azusa/data/backups',
          startupBackupTrigger: 'skipped_daily_exists',
          backups: empty ? [] : [backup, manual],
          retention: {
            maxAutomatic: 10,
            automaticCount: empty ? 0 : 1,
            manualCount: empty ? 0 : 1,
          },
          cliCommands: {
            backup: 'npm run db:backup',
            verifyRestore: 'npm run db:restore -- --from latest',
            activeRestore: `npm run db:restore -- --from <backup-id> --to "${databasePath}" --force-overwrite-active`,
          },
        },
      }),
    );
    await page.goto('/settings/team/planning-and-capacity');
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    await expect(
      nav.getByRole('link', { name: 'Planning and capacity' }),
    ).toHaveAttribute('aria-current', 'page');
    const teamPicker = page.getByRole('button', {
      name: 'Team: Palawan. Switch Team',
    });
    await expect(teamPicker).toHaveCSS('min-height', '40px');
    await teamPicker.press('ArrowDown');
    const teamMenu = page.getByRole('menu', { name: 'Switch Team' });
    await expect(
      teamMenu
        .getByRole('group', { name: 'Payments ART' })
        .getByRole('menuitemradio', { name: 'Palawan' }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(teamPicker).toBeFocused();
    const workday = page.getByRole('spinbutton', { name: 'Workday hours' });
    await expect(workday).toHaveCSS('width', '72px');
    if (width === 1440) {
      const seed = page.getByRole('spinbutton', { name: 'Seed velocity' });
      expect((await bounds(seed)).y).toBeCloseTo((await bounds(workday)).y, 0);
    }
    await expect(page.getByText('Sprint override', { exact: true })).toHaveCSS(
      'background-color',
      'rgb(252, 239, 226)',
    );
    await expect(
      page.getByRole('spinbutton', { name: 'Training' }),
    ).toHaveValue('4');
    await page.getByRole('radio', { name: '% of available capacity' }).check();
    await expect(
      page.getByRole('spinbutton', { name: 'Training' }),
    ).toHaveValue('5');
    await page.getByRole('button', { name: 'Save Team defaults' }).click();
    await expect(page.getByText('Team defaults saved.')).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('radio', { name: '% of available capacity' }),
    ).toBeChecked();
    await page.getByRole('radio', { name: 'Fixed hours' }).check();
    await expect(
      page.getByRole('spinbutton', { name: 'Training' }),
    ).toHaveValue('4');
    await page.screenshot({
      path: info.outputPath('planning-and-capacity.png'),
      fullPage: true,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    const profile = page.getByRole('button', { name: 'Account menu' });
    await profile.click();
    await expect(
      page.getByRole('menuitem', { name: 'Settings' }),
    ).toHaveAttribute('aria-current', 'page');
    await page.getByRole('menuitem', { name: 'About' }).click();
    const about = page.getByRole('dialog', { name: 'About', exact: true });
    await expect(about.getByText('Build visual-check')).toBeVisible();
    expect((await bounds(about)).width).toBe(548);
    const time = about.locator('time');
    expect(
      await time.evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(
      await time.evaluate((element) => element.clientWidth),
    );
    const backupTime = await bounds(time);
    const backupLink = await bounds(
      about.getByRole('link', { name: 'Backup and data' }),
    );
    expect(backupTime.y).toBeCloseTo(backupLink.y, 0);
    await about.getByRole('button', { name: 'Copy database path' }).click();
    await expect(about.getByRole('status')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      databasePath,
    );
    await page.screenshot({ path: info.outputPath('about.png') });
    await about.getByRole('link', { name: 'Backup and data' }).click();
    await expect(page).toHaveURL('/settings/app/backup-and-data');
    await expect(page.getByText('Healthy', { exact: true })).toBeVisible();
    await expect(page.getByText(backup.backupId)).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: 'Healthy' }),
    ).toHaveCSS('background-color', 'rgb(231, 243, 234)');
    const backups = page.getByRole('region', { name: 'Backups' });
    await expect(backups.getByRole('columnheader')).toHaveText([
      'Snapshot',
      'Kind',
      'Taken',
    ]);
    await expect(backups.getByText('Manual', { exact: true })).toHaveCSS(
      'background-color',
      'rgb(252, 239, 226)',
    );
    await expect(
      backups.getByText(/an automatic snapshot already exists for today/i),
    ).toBeVisible();
    const commands = page.getByRole('region', { name: 'Back up or restore' });
    const backupCommand = commands.getByText('npm run db:backup', {
      exact: true,
    });
    const restoreCommand = commands.getByText(/--force-overwrite-active/);
    await expect(backupCommand).toHaveCSS(
      'background-color',
      'rgb(26, 27, 34)',
    );
    expect((await bounds(backupCommand)).y).toBeCloseTo(
      (await bounds(restoreCommand)).y,
      0,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({
      path: info.outputPath('backup-healthy.png'),
      fullPage: true,
    });
    empty = true;
    await page.reload();
    await expect(page.getByText('No verified backups yet.')).toBeVisible();
    await page.screenshot({
      path: info.outputPath('backup-empty.png'),
      fullPage: true,
    });
    health = 'problem_found';
    await page.reload();
    await expect(
      page.getByText('Problem found', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Restore a verified backup.')).toBeVisible();
    await expect(page.getByRole('button', { name: /restore/i })).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath('backup-problem.png'),
      fullPage: true,
    });
  });
}
for (const width of [1440, 1024, 768]) {
  test(`shell geometry, tokens and overlays at ${width}px`, async ({
    page,
  }, info) => {
    await page.route('**/api/organization/context', (route) =>
      route.fulfill({ json: { trains: [] } }),
    );
    await page.setViewportSize({ width, height: 1000 });
    await freezeClock(page);
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const header = page.getByRole('banner');
    const today = page.getByTestId('today-widget');
    await expect(today).toHaveAttribute(
      'aria-label',
      'Current date, calendar week, PI and sprint status, and local time',
    );
    const nav = page.getByRole('button', { name: 'Open navigation' });
    const search = page.getByRole('button', { name: 'Search', exact: true });
    const profile = page.getByRole('button', { name: 'Account menu' });
    await expect(today).toContainText('2026/11/08');
    await expect(today).toContainText('CW45.7');
    await expect(today).toContainText('No active PI · No active Sprint');
    await expect(today).toContainText('1930h');
    const zone = today.getByText('PHT', { exact: true });
    await expect(zone).toHaveCSS('font-size', '10.5px');
    await expect(header).toHaveCSS('position', 'sticky');
    await expect(header).toHaveCSS('top', '0px');
    for (const card of await page.locator('main > section').all()) {
      await expect(card).toHaveCSS('border-top-width', '0px');
      await expect(card).toHaveCSS('box-shadow', 'none');
    }
    const timeBox = await bounds(today);
    await expect(today).toHaveCSS('position', 'static');
    expect(timeBox.x + timeBox.width).toBeCloseTo(
      (await bounds(search)).x - 20,
      0,
    );
    for (const row of await today.locator(':scope > span').all()) {
      const rowBox = await bounds(row);
      expect(rowBox.x + rowBox.width).toBeCloseTo(timeBox.x + timeBox.width, 0);
    }
    expect((await bounds(profile)).x + 40).toBeCloseTo(width - 28, 0);
    const headerHeight = (await bounds(header)).height;
    for (const [element, size] of [
      [nav, 64],
      [nav.locator('img'), 60],
      [search, 40],
      [profile, 40],
    ] as const) {
      expect((await bounds(element)).width).toBe(size);
      expect((await bounds(element)).height).toBe(size);
    }
    for (const control of [nav, search, profile])
      expect(overlaps(timeBox, await bounds(control))).toBe(false);
    const background = page.getByTestId('asanoha-background').first();
    expect((await bounds(background)).width).toBeCloseTo(width * 0.8, 0);
    expect((await bounds(background)).height).toBeCloseTo(width * 0.8, 0);
    await expect(background).toHaveCSS('pointer-events', 'none');
    for (const [token, hex] of Object.entries({
      'page-bg': '#f4f1ec',
      surface: '#ffffff',
      ink: '#1a1b22',
      'brand-orange': '#e07f24',
      'orange-text': '#a65307',
      'clock-orange': '#a65307',
    })) {
      const value = await page.evaluate(
        (name) =>
          getComputedStyle(document.documentElement)
            .getPropertyValue(`--color-${name}`)
            .trim(),
        token,
      );
      const normalized = value.replace(
        /^#([\da-f])([\da-f])([\da-f])$/i,
        '#$1$1$2$2$3$3',
      );
      expect(normalized.toLowerCase()).toBe(hex);
    }
    expect(
      rgbToHex(
        await page
          .locator('body')
          .evaluate((el) => getComputedStyle(el).backgroundColor),
      ),
    ).toBe('#f4f1ec');
    await expect(
      page.getByRole('heading', { name: 'Team PI board', exact: true }).first(),
    ).toHaveCSS('font-family', /Zen Kaku Gothic New/);
    await expect(page.locator('body')).toHaveCSS(
      'font-family',
      /IBM Plex Sans/,
    );
    await expect(today.locator('time')).toHaveCSS(
      'font-family',
      /IBM Plex Mono/,
    );
    await expect(today.locator('time')).toHaveCSS('color', 'rgb(166, 83, 7)');
    await expect(page.getByRole('navigation', { name: 'Context' })).toHaveCount(
      0,
    );
    await expect(page.getByText('Payments ART')).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`${width}-shell.png`),
      fullPage: true,
    });
    await nav.click();
    const menu = page.locator('#azusa-navigation');
    expect((await bounds(menu)).width).toBe(290);
    await expect(menu.locator('a')).toHaveCount(10);
    await expect(menu.getByRole('link', { name: 'Settings' })).toHaveCount(0);
    await expect(
      menu.getByRole('link', { name: 'Team PI board', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await page.screenshot({
      path: info.outputPath(`${width}-navigation.png`),
      fullPage: true,
    });
    await profile.click();
    await expect(menu).toHaveCount(0);
    const account = page.getByRole('menu', { name: 'Account', exact: true });
    expect((await bounds(account)).width).toBe(270);
    await expect(account).toContainText('Scrum Master');
    await expect(account).toContainText('No ART or team configured');
    await expect(account).not.toContainText('local:sm');
    const preferences = account.getByRole('menuitem', { name: /Preferences/ });
    await expect(preferences).toHaveAttribute('href', '/preferences');
    await expect(preferences).not.toHaveAttribute('aria-disabled');
    await expect(
      account.getByRole('menuitem', { name: 'Settings' }),
    ).toHaveAttribute('href', '/settings');
    await page.screenshot({
      path: info.outputPath(`${width}-profile.png`),
      fullPage: true,
    });
    await page.keyboard.press('Escape');
    await expect(profile).toBeFocused();
    await search.click();
    const input = page.getByRole('searchbox', { name: 'Search' });
    await expect(input).toBeFocused();
    await expect(input).toHaveCSS('outline-style', 'none');
    await expect(input.locator('..')).toHaveCSS('outline-width', '2px');
    await expect(input.locator('..')).toHaveCSS('border-radius', '20px');
    expect((await bounds(input.locator('..'))).width).toBe(280);
    expect((await bounds(header)).height).toBe(headerHeight);
    expect((await bounds(profile)).x + 40).toBeCloseTo(width - 28, 0);
    if (width < 1100) await expect(today).toHaveCSS('visibility', 'hidden');
    else {
      await expect(today).toHaveCSS('visibility', 'visible');
      expect(
        overlaps(await bounds(today), await bounds(input.locator('..'))),
      ).toBe(false);
    }
    expect(overlaps(await bounds(nav), await bounds(input.locator('..')))).toBe(
      false,
    );
    expect(
      overlaps(await bounds(profile), await bounds(input.locator('..'))),
    ).toBe(false);
    await page.screenshot({
      path: info.outputPath(`${width}-search.png`),
      fullPage: true,
    });
    await input.press('Escape');
    await expect(today).toHaveCSS('visibility', 'visible');
    await expect(
      page.getByRole('button', { name: 'Search', exact: true }),
    ).toBeFocused();
    await nav.focus();
    await nav.press('ArrowDown');
    const links = page.locator('#azusa-navigation a');
    await expect(links.first()).toBeFocused();
    await page.keyboard.press('End');
    await expect(links.last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(links.first()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(links.last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(nav).toBeFocused();
    await nav.click();
    await nav.press('ArrowUp');
    await expect(page.locator('#azusa-navigation a').last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(nav).toHaveCSS('outline-width', '2px');
    await nav.press('End');
    await page.locator('#azusa-navigation a').last().press('Tab');
    await expect(search).toBeFocused();
    await expect(page.locator('#azusa-navigation')).toHaveCount(0);
    await profile.click();
    await profile.press('ArrowDown');
    const profileMenu = page.locator('#azusa-profile-menu');
    await expect(preferences).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(
      profileMenu.getByRole('menuitem', { name: 'Settings' }),
    ).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const glossary = profileMenu.getByRole('menuitem', { name: 'Glossary' });
    await expect(glossary).toBeFocused();
    await expect(glossary).toHaveAttribute('href', '/glossary');
    await page.keyboard.press('ArrowDown');
    await expect(
      profileMenu.getByRole('menuitem', { name: 'About' }),
    ).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#azusa-profile-menu')).toHaveCount(0);

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

for (const width of [1440, 1024, 768]) {
  test(`Settings organization trees at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 950 });
    const trainId = 'payments-art';
    const team = {
      id: 'palawan',
      trainId,
      name: 'Palawan',
      recordStatus: 'active',
      sprintOffsetWorkdays: -1,
      hoursPerDay: 8,
    };
    const secondTeam = {
      ...team,
      id: 'cebu',
      name: 'Cebu',
      sprintOffsetWorkdays: 1,
    };
    const pi = {
      id: 'pi-1',
      trainId,
      name: 'PI-2027.1',
      recordStatus: 'active',
      lifecycleStatus: 'planning',
      startDate: '2027-01-04',
      endDate: '2027-03-12',
    };
    const secondPi = {
      ...pi,
      id: 'pi-2',
      name: 'PI-2027.2',
      startDate: '2027-03-15',
      endDate: '2027-05-21',
    };
    const fixtures = {
      trains: [{ id: trainId, name: 'Payments ART', recordStatus: 'active' }],
      teams: [team, secondTeam],
      members: [
        {
          id: 'sam',
          teamId: team.id,
          initials: 'SM',
          fullName: 'Sam Morales',
          recordStatus: 'active',
          role: 'SM',
          fteFactor: 1,
          location: { code: 'PH', name: 'Philippines' },
          contributesToDevCapacity: false,
        },
      ],
      pis: [
        {
          ...pi,
          iterations: [
            {
              id: 'sprint-1',
              piId: pi.id,
              name: '2706',
              kind: 'development',
              startDate: '2027-02-01',
              endDate: '2027-02-12',
            },
          ],
        },
        {
          ...secondPi,
          iterations: [
            {
              id: 'sprint-2',
              piId: secondPi.id,
              name: '2720',
              kind: 'ip',
              startDate: '2027-05-10',
              endDate: '2027-05-21',
            },
          ],
        },
      ],
    };
    for (const [resource, rows] of Object.entries(fixtures))
      await page.route(
        (url) => url.pathname === `/api/organization/${resource}`,
        (route) => route.fulfill({ json: rows }),
      );
    await page.goto('/settings/organization/arts-and-teams');
    const intro = (title: string) =>
      page.getByRole('heading', { name: title, exact: true }).locator('..');
    const expectFullIntro = async (title: string) => {
      const header = intro(title);
      expect((await bounds(header.locator('p'))).width).toBeCloseTo(
        (await bounds(header)).width,
      );
    };
    await expectFullIntro('ARTs and teams');
    const artPicker = page.getByRole('combobox', { name: 'ART', exact: true });
    const emptyArtOption = artPicker.locator('option').filter({
      hasText: /^Select ART$/,
    });
    await expect(artPicker).toBeVisible();
    await expect(artPicker).toHaveCSS('font-family', /IBM Plex Sans/);
    await expect(artPicker).toHaveCSS('font-size', '14px');
    await expect(artPicker).toHaveCSS('font-weight', '700');
    await expect(emptyArtOption).toHaveCount(0);
    await page.getByRole('button', { name: 'Expand all' }).click();
    await expect(
      page.getByRole('button', { name: /^Palawan \(/ }).locator('svg'),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Members of Palawan' }),
    ).toContainText('Sam Morales');
    await expect(
      page.getByRole('region', { name: 'Members of Cebu' }),
    ).toBeVisible();
    await expect(page.getByText('Starts 1 day earlier')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({
      path: info.outputPath('arts-and-teams-tree.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Collapse all' }).click();
    await expect(
      page.getByRole('region', { name: 'Members of Palawan' }),
    ).toHaveCount(0);

    await page.clock.setFixedTime(new Date('2027-02-04T01:00:00Z'));
    await page.goto('/settings/organization/iterations');
    await expectFullIntro('Iterations');
    await expect(artPicker).toBeVisible();
    await expect(artPicker).toHaveCSS('font-family', /IBM Plex Sans/);
    await expect(artPicker).toHaveCSS('font-size', '14px');
    await expect(artPicker).toHaveCSS('font-weight', '700');
    await expect(emptyArtOption).toHaveCount(0);
    await expect(page.getByText('Team schedule preview')).toHaveCount(0);
    await page.getByRole('button', { name: 'Expand all' }).click();
    await expect(
      page
        .getByRole('button', { name: 'PI-2027.1', exact: true })
        .locator('svg'),
    ).toBeVisible();
    await expect(page.getByText('2 Teams', { exact: true })).toBeVisible();
    await expect(page.getByText('Current', { exact: true })).toHaveCSS(
      'background-color',
      'rgb(253, 231, 209)',
    );
    await expect(page.getByText('Upcoming', { exact: true })).toHaveCSS(
      'background-color',
      'rgb(228, 238, 252)',
    );
    await expect(
      page.getByRole('region', { name: 'Sprints in PI-2027.1' }),
    ).toContainText('2706');
    await expect(
      page.getByRole('region', { name: 'Sprints in PI-2027.2' }),
    ).toContainText('IP');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({
      path: info.outputPath('iteration-tree.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Collapse all' }).click();
    await expect(
      page.getByRole('region', { name: 'Sprints in PI-2027.2' }),
    ).toHaveCount(0);
  });
}

test('all ten destinations render with their intended screen', async ({
  page,
}) => {
  test.setTimeout(90000); // Includes cold compilation across ten routes.
  await freezeClock(page);
  for (const destination of destinations) {
    await page.goto(destination.href);
    await expect(page).toHaveTitle(`${destination.title} · Azusa`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      destination.title,
    );
    if (destination.href === '/capacity') {
      await expect(
        page.getByRole('main').getByRole('link', {
          name: 'Team calendar',
          exact: true,
        }),
      ).toHaveCount(0);
      continue;
    }
    if (destination.href === '/calendar') {
      await expect(
        page.getByRole('main').getByRole('link', { name: 'Sprint planning' }),
      ).toHaveAttribute('href', '/sprint-planning');
      continue;
    }
    if (destination.href === '/') {
      await expect(page.locator('[data-pi-board-viewport]')).toBeVisible();
      continue;
    }
    if (destination.href === '/projects') {
      await expect(page.getByRole('main')).not.toContainText(
        'This feature is not yet implemented.',
      );
      continue;
    }
    if (destination.href === '/pi-brief') {
      const main = page.getByRole('main');
      await expect(
        main
          .getByText('Select a Team and PI to view the brief.')
          .or(main.getByRole('heading', { name: 'PI objectives' })),
      ).toBeVisible();
      await expect(main).not.toContainText(
        'This feature is not yet implemented.',
      );
      continue;
    }
    if (destination.href === '/backlog') {
      const main = page.getByRole('main');
      await expect(
        main.getByRole('group', { name: 'Backlog filters' }),
      ).toHaveCount(0);
      await expect(
        main.getByRole('button', { name: '+ Work item', exact: true }),
      ).toBeVisible();
      await expect(main).not.toContainText(
        'This feature is not yet implemented.',
      );
      continue;
    }
    await expect(page.locator('main')).toContainText(
      `${destination.milestone} · ${destination.feature}`,
    );
    await expect(page.locator('main')).toContainText(
      'This feature is not yet implemented.',
    );
    await expect(
      page.getByRole('heading', { name: 'Foundation status' }),
    ).toHaveCount(0);
  }
  await page.goto('/settings');
  await expect(page).toHaveURL('/settings/organization/arts-and-teams');
});

test('all 54 Kumiko icons preserve wrapper geometry and size ramp', async ({
  page,
}, info) => {
  const names = Object.keys(kumikoIcons) as KumikoIconName[];
  await page.setContent(
    `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:20px;background:#F4F1EC;padding:30px">${names.map((name) => `<div>${renderToStaticMarkup(createElement(KumikoIcon, { name, size: 40, label: name }))}<p>${name}</p></div>`).join('')}</div>`,
  );
  await expect(page.locator('svg')).toHaveCount(54);
  for (const icon of await page.locator('svg').all()) {
    await expect(icon).toHaveAttribute('viewBox', '0 0 24 24');
    await expect(icon).toHaveAttribute('fill', 'none');
    await expect(icon).toHaveAttribute('stroke-width', '1.75');
    expect((await bounds(icon)).width).toBe(40);
  }
  await page.screenshot({
    path: info.outputPath('kumiko-icons.png'),
    fullPage: true,
  });
  for (const size of [12, 13, 15, 16, 18, 20, 24, 32, 40]) {
    await page.setContent(
      renderToStaticMarkup(
        createElement(KumikoIcon, { name: 'team-board', size }),
      ),
    );
    expect((await bounds(page.locator('svg'))).width).toBe(size);
    await expect(page.locator('svg')).toHaveAttribute(
      'stroke-width',
      String(size >= 16 ? 1.75 : size >= 13 ? 2.2 : 2.6),
    );
  }
});

test.describe('Development fault injection', () => {
  test.use({ baseURL: 'http://127.0.0.1:3101' });

  test('structured failure stages are visible in the error scene', async ({
    page,
  }, info) => {
    await freezeClock(page);
    for (const stage of ['init', 'backup', 'migration']) {
      await page.setExtraHTTPHeaders({ 'x-azusa-test-simulate-error': stage });
      await page.goto('/');
      const alert = page.locator('main').getByRole('alert');
      await expect(alert).toContainText(`${stage}: Simulated failure`);
      await expect(alert).toHaveCSS('border-top-width', '1px');
      await expect(alert).toContainText(
        'docs/operations/database-and-recovery.md',
      );
      expect(
        (await alert.textContent())?.match(
          /docs\/operations\/database-and-recovery\.md/g,
        ),
      ).toHaveLength(1);
      expect(
        (
          await page.request.get('/api/health', {
            headers: { 'x-azusa-test-simulate-error': stage },
          })
        ).status(),
      ).toBe(503);
      await page.screenshot({
        path: info.outputPath(`${stage}-error.png`),
        fullPage: true,
      });
    }
  });
});

for (const width of [1440, 1024, 768]) {
  test(`populated shell and Organization header at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.clock.setFixedTime(new Date('2027-01-01T02:00:00Z'));
    await page.route('**/api/organization/context', (route) =>
      route.fulfill({
        json: {
          trains: [
            {
              id: 'payments',
              name: 'Payments ART',
              recordStatus: 'active',
              teams: [
                {
                  id: 'palawan',
                  name: 'Palawan',
                  sprintOffsetWorkdays: -1,
                  hoursPerDay: 8,
                  recordStatus: 'active',
                },
                {
                  id: 'cebu',
                  name: 'Cebu',
                  sprintOffsetWorkdays: 0,
                  hoursPerDay: 8,
                  recordStatus: 'active',
                },
              ],
              pis: [
                {
                  id: 'pi',
                  name: 'PI-2027.1',
                  startDate: '2027-01-01',
                  endDate: '2027-01-29',
                  lifecycleStatus: 'planning',
                  recordStatus: 'active',
                  iterations: [
                    {
                      id: 'sprint',
                      name: '2702',
                      kind: 'development',
                      startDate: '2027-01-04',
                      endDate: '2027-01-15',
                    },
                  ],
                },
                {
                  id: 'next-pi',
                  name: 'PI-2027.2',
                  startDate: '2027-02-01',
                  endDate: '2027-02-26',
                  lifecycleStatus: 'planning',
                  recordStatus: 'active',
                  iterations: [],
                },
                {
                  id: 'past-pi',
                  name: 'PI-2026.4',
                  startDate: '2026-10-05',
                  endDate: '2026-12-18',
                  lifecycleStatus: 'planning',
                  recordStatus: 'active',
                  iterations: [],
                },
              ],
            },
            {
              id: 'platform',
              name: 'Platform ART',
              recordStatus: 'active',
              teams: [
                {
                  id: 'samar',
                  name: 'Samar',
                  sprintOffsetWorkdays: 0,
                  hoursPerDay: 8,
                  recordStatus: 'active',
                },
              ],
              pis: [],
            },
          ],
        },
      }),
    );
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const header = page.getByRole('banner');
    const context = page.getByRole('navigation', { name: 'Context' });
    const today = page.getByTestId('today-widget');
    const profile = page.getByRole('button', { name: 'Account menu' });
    const search = page.getByRole('button', { name: 'Search', exact: true });
    const team = context.getByRole('button', { name: /Switch Team/ });
    const pi = context.getByRole('button', { name: /Switch PI/ });
    await expect(
      context.getByRole('link', { name: 'Payments ART' }),
    ).toHaveAttribute('href', '/program-board');
    await expect(today).toContainText('PI-2027.1 · Sprint 2702');
    const sprintLabel = today.getByText('PI-2027.1 · Sprint 2702', {
      exact: true,
    });
    for (const label of [
      team.getByText('Palawan'),
      pi.getByText('PI-2027.1'),
      sprintLabel,
    ]) {
      expect(
        await label.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
    }
    expect(overlaps(await bounds(context), await bounds(today))).toBe(false);
    expect(overlaps(await bounds(context), await bounds(search))).toBe(false);
    await expect(team).toHaveCSS('min-height', '36px');
    await expect(pi).toHaveCSS('border-radius', '9px');
    await header.screenshot({
      path: info.outputPath(`${width}-populated-header.png`),
    });

    await team.press('ArrowDown');
    const choices = page.getByRole('menu', { name: 'Switch Team' });
    await expect(
      choices.getByRole('group', { name: 'Payments ART' }),
    ).toBeVisible();
    await expect(
      choices.getByRole('group', { name: 'Platform ART' }),
    ).toBeVisible();
    const palawan = choices.getByRole('menuitemradio', { name: 'Palawan' });
    await expect(palawan).toBeFocused();
    await expect(palawan).toHaveAttribute('aria-checked', 'true');
    await expect(palawan).toHaveCSS('font-weight', '700');
    expect((await bounds(choices)).width).toBe(260);
    await page.screenshot({
      path: info.outputPath(`${width}-team-picker.png`),
    });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(team).toHaveAccessibleName(/Cebu/);
    expect(
      await team
        .getByText('Cebu')
        .evaluate((element) => element.scrollWidth <= element.clientWidth),
    ).toBe(true);
    await expect(today).toContainText('PI-2027.1 · No active Sprint');
    await page.reload();
    await expect(team).toHaveAccessibleName(/Cebu/);

    await pi.press('ArrowDown');
    const piMenu = page.getByRole('menu', { name: 'Switch PI' });
    const currentPi = piMenu.getByRole('menuitemradio', { name: /PI-2027\.1/ });
    await expect(currentPi).toContainText('Jan 2027');
    await expect(currentPi.getByText('Current', { exact: true })).toBeVisible();
    await expect(
      piMenu
        .getByRole('menuitemradio', { name: /PI-2027\.2/ })
        .getByText('Upcoming', { exact: true }),
    ).toBeVisible();
    const pastPi = piMenu.getByRole('menuitemradio', { name: /PI-2026\.4/ });
    await expect(pastPi).toContainText('Oct – Dec 2026');
    await expect(pastPi.getByText('Done', { exact: true })).toBeVisible();
    // Prototype PI menu marks selection with tint + weight only, no check icon.
    await expect(piMenu.locator('svg')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`${width}-pi-picker.png`) });
    expect((await bounds(piMenu)).x).toBeCloseTo((await bounds(pi)).x, 0);
    const piOptions = piMenu.getByRole('menuitemradio');
    await expect(piOptions.nth(0)).toContainText('PI-2027.2');
    await expect(piOptions.nth(1)).toContainText('PI-2027.1');
    await expect(piOptions.nth(2)).toContainText('PI-2026.4');
    await expect(piOptions.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(currentPi).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await expect(today).toContainText('PI-2027.2 · No active Sprint');
    await pi.click();
    await search.click();
    await expect(piMenu).toHaveCount(0);
    const input = page.getByRole('searchbox', { name: 'Search' });
    expect(
      overlaps(await bounds(context), await bounds(input.locator('..'))),
    ).toBe(false);
    await expect(today).toHaveCSS(
      'visibility',
      width < 1100 ? 'hidden' : 'visible',
    );
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
    await profile.click();
    await expect(page.getByRole('menu', { name: 'Account' })).toContainText(
      'Cebu · Payments ART',
    );
    await page.screenshot({
      path: info.outputPath(`${width}-populated-profile.png`),
    });

    await page.goto('/organization');
    await expect(page).toHaveURL('/settings/organization/arts-and-teams');
    await expect(today).toHaveCount(0);
    await expect(context).toHaveCount(0);
    const account = page.getByRole('menu', { name: 'Account' });
    const entry = account.getByRole('menuitem', { name: 'Settings' });
    if (!(await account.isVisible())) await profile.click();
    await expect(entry).toHaveAttribute('aria-current', 'page');
    await expect(account).toContainText('Cebu · Payments ART');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(
      page
        .getByRole('navigation', { name: 'Primary navigation' })
        .locator('[aria-current]'),
    ).toHaveCount(0);
    await search.click();
    await expect(input).toHaveAttribute('placeholder', 'Search organization…');
    expect(
      overlaps(await bounds(input.locator('..')), await bounds(profile)),
    ).toBe(false);
    await header.screenshot({
      path: info.outputPath(`${width}-organization-header.png`),
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}
