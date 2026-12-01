import { expect, type Locator } from '@playwright/test';
import { getServerTodayIsoDate } from '../../src/domain/calendar/iso-week';
import {
  calendarDates,
  calendarTest as test,
  populateCalendar,
} from '../support/calendar-browser-fixture';
import { createHolidayMonthPis } from '../support/holiday-management-fixture';
import { bounds, overlaps } from '../support/visual-helpers';

const tableHeadings = [
  'Holidays in this sprint',
  'Milestones in this sprint',
  'Scrum ceremonies',
  'Meetings',
];

async function insideViewport(locator: Locator, width: number) {
  const box = await bounds(locator);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.height).toBeGreaterThan(0);
  return box;
}

test('Geometry keeps calendar context, grids, Key and tables within the page', async ({
  page,
  calendar,
  request,
}, info) => {
  test.setTimeout(180_000);
  const holidayMonth = await createHolidayMonthPis(
    request,
    (await calendar.read()).team.trainId,
  );
  const holiday = await populateCalendar(calendar);
  try {
    await page.clock.setFixedTime(new Date('2037-02-23T06:11:00.000Z'));
    const context = page.getByRole('navigation', { name: 'Context' });
    const grid = page.getByRole('table', { name: 'Sprint calendar' });
    const gridScroll = page.getByRole('region', {
      name: 'Calendar grid scroll area',
    });
    const key = page.getByRole('complementary', { name: 'Key', exact: true });
    const nav = page.getByRole('button', { name: 'Open navigation' });
    for (const width of [1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const sprint of calendar.iterations.slice(0, 3)) {
        await page.goto(`/calendar?${calendar.query(sprint.id)}`);
        await expect(
          page.getByRole('heading', { name: 'Team calendar' }),
        ).toBeVisible();
        await expect(grid).toBeVisible();
        const contextItems = [
          context.getByRole('link', { name: calendar.train }),
          context.getByRole('button', { name: /Switch Team/ }),
          context.getByRole('button', { name: /Switch PI/ }),
          context.getByRole('button', { name: /Switch Sprint/ }),
        ];
        for (const [index, label] of [
          calendar.train,
          'Calendar team',
          'Calendar PI',
          sprint.name,
        ].entries()) {
          await expect(contextItems[index]!).toContainText(label);
        }
        const picks = await Promise.all(
          contextItems.map((item) => insideViewport(item, width)),
        );
        for (const [index, item] of picks.entries()) {
          if (index > 0) {
            expect(item.x).toBeGreaterThan(picks[index - 1]!.x);
            expect(overlaps(picks[index - 1]!, item)).toBe(false);
          }
        }
        for (const control of [
          nav,
          page.getByTestId('today-widget'),
          page.getByRole('button', { name: 'Account menu' }),
        ]) {
          expect(overlaps(await bounds(control), await bounds(context))).toBe(
            false,
          );
        }
        await nav.click();
        await expect(
          page
            .getByRole('navigation', { name: 'Primary navigation' })
            .getByRole('link', { name: 'Team calendar' }),
        ).toHaveAttribute('aria-current', 'page');
        await page.keyboard.press('Escape');

        const weekBands = grid.getByRole('columnheader', { name: /^CW\d{2}$/ });
        await expect(weekBands).toHaveCount(sprint.weeks);
        for (const band of await weekBands.all())
          await expect(band).toHaveAttribute('colspan', '7');
        const dayHeaders = grid.locator('th[data-date]');
        const [weekday, weekend] = await Promise.all([
          bounds(dayHeaders.first()),
          bounds(dayHeaders.nth(5)),
        ]);
        expect(
          Math.abs(weekend.width - weekday.width * 0.55),
        ).toBeLessThanOrEqual(1);
        const scrollBox = await insideViewport(gridScroll, width);
        const keyBox = await insideViewport(key, width);
        const panelBoxes = await Promise.all(
          tableHeadings.map((name) =>
            insideViewport(
              page.getByRole('region', { name, exact: true }),
              width,
            ),
          ),
        );
        expect(scrollBox.y + scrollBox.height).toBeLessThanOrEqual(keyBox.y);
        for (const [index, box] of panelBoxes.entries()) {
          expect(box.y).toBeGreaterThanOrEqual(keyBox.y + keyBox.height);
          for (const other of panelBoxes.slice(index + 1))
            expect(overlaps(box, other)).toBe(false);
        }
        if (width === 1440) {
          expect(panelBoxes[0]!.y).toBe(panelBoxes[1]!.y);
          expect(panelBoxes[2]!.y).toBe(panelBoxes[3]!.y);
          expect(panelBoxes[0]!.x).toBe(panelBoxes[2]!.x);
          expect(panelBoxes[1]!.x).toBe(panelBoxes[3]!.x);
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        if (sprint.weeks === 2) {
          const header = grid.getByRole('button', {
            name: `Milestones for ${calendarDates.planning}`,
          });
          await expect(header).toHaveCSS('background-color', 'rgb(208, 0, 0)');
          await expect(
            page.getByText('Release code freeze', { exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole('row', { name: /Calendar fixture day/ }),
          ).toBeVisible();
          await expect(
            grid.getByRole('button', {
              name: `Ken Tan · ${calendarDates.holiday} HOL est.`,
              exact: true,
            }),
          ).toBeVisible();
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: info.outputPath(`calendar-${sprint.weeks}w-${width}.png`),
          fullPage: true,
        });
        if (width === 1440) {
          await page.getByRole('radio', { name: 'Dev hours' }).click();
          await expect(
            grid.getByRole('columnheader', { name: 'Dev h' }),
          ).toBeVisible();
          await page.screenshot({
            path: info.outputPath(
              `calendar-${sprint.weeks}w-dev-hours-${width}.png`,
            ),
            fullPage: true,
          });
        }
      }

      await page.getByRole('link', { name: /Manage holidays/ }).click();
      await expect(page).toHaveURL(/\/calendar\/holidays/);
      const train = page.getByRole('combobox', { name: 'Train' });
      await expect(train).toHaveValue(holidayMonth.trainId);
      await expect(
        page.getByText(`2 in use across ${calendar.train}`),
      ).toBeVisible();
      await insideViewport(train, width);
      const locations = page.getByRole('table', {
        name: 'Read-only locations',
      });
      const annualGrid = page.getByRole('table', {
        name: `${holidayMonth.year} holiday calendar`,
      });
      const month = annualGrid.getByRole('rowheader', {
        name: new RegExp(`^${holidayMonth.month}`),
      });
      const currentPi = month.getByText(`${holidayMonth.current} · now`);
      const otherPi = month.getByText(holidayMonth.other);
      await expect(currentPi).toHaveCSS(
        'background-color',
        'rgb(252, 239, 226)',
      );
      await expect(otherPi).toHaveCSS('background-color', 'rgb(243, 239, 233)');
      for (const tag of [currentPi, otherPi]) {
        const monthBox = await bounds(month);
        const tagBox = await bounds(tag);
        expect(tagBox.x + tagBox.width).toBeLessThanOrEqual(
          monthBox.x + monthBox.width,
        );
        expect(tagBox.y).toBeGreaterThan(monthBox.y + 18);
      }
      await expect(
        locations.getByText('Philippines', { exact: true }),
      ).toBeVisible();
      await expect(
        locations.getByText('Singapore', { exact: true }),
      ).toBeVisible();
      await expect(locations.getByRole('button')).toHaveCount(0);
      await expect(locations.getByRole('textbox')).toHaveCount(0);
      await expect(annualGrid.getByRole('rowheader')).toHaveCount(12);
      await expect(
        annualGrid.getByRole('columnheader', { name: 'Philippines' }),
      ).toBeVisible();
      const locationsBox = await insideViewport(
        page.getByRole('region', { name: 'Locations table' }),
        width,
      );
      const annualBox = await insideViewport(
        page.getByRole('region', { name: 'Annual holiday grid' }),
        width,
      );
      expect(locationsBox.y + locationsBox.height).toBeLessThanOrEqual(
        annualBox.y,
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: info.outputPath(`calendar-holidays-${width}.png`),
        fullPage: true,
      });
    }
  } finally {
    const response = await request.delete(
      `/api/calendar/holidays/${holiday.id}`,
    );
    expect(response.ok(), await response.text()).toBe(true);
  }
});

test('Today outlines the server date from the header through the member rows', async ({
  page,
  calendar,
}, info) => {
  const today = getServerTodayIsoDate();
  const date = new Date(`${today}T00:00:00Z`);
  const dayOfWeek = date.getUTCDay();
  const dateInWeek = (offset: number) => {
    const day = new Date(date);
    day.setUTCDate(day.getUTCDate() - ((dayOfWeek + 6) % 7) + offset);
    return day.toISOString().slice(0, 10);
  };
  const trainId = (await calendar.read()).team.trainId;
  const startDate = dateInWeek(0);
  const endDate = dateInWeek(11);
  const { id: piId } = await calendar.send<{ id: string }>('organization/pis', {
    trainId,
    name: 'Current calendar PI',
    startDate,
    endDate,
  });
  const { id: iterationId } = await calendar.send<{ id: string }>(
    `organization/pis/${piId}/iterations`,
    { name: 'Current sprint', startDate, endDate, kind: 'development' },
  );
  const view = await calendar.read(iterationId, calendar.teamId, piId);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(
    `/calendar?${calendar.query(iterationId, calendar.teamId, piId)}`,
  );
  const grid = page.getByRole('table', { name: 'Sprint calendar' });
  const marked = grid.locator('[data-today="true"]');
  await expect(marked).toHaveCount(view.members.length + 1);
  const header = marked.first();
  await expect(header).toHaveAttribute('data-date', today);
  await expect(grid.locator('th[data-current="true"]')).toHaveCSS(
    'border-left-color',
    'rgb(224, 127, 36)',
  );
  if (dayOfWeek >= 1 && dayOfWeek <= 5)
    await expect(header.getByRole('button')).toHaveCSS(
      'background-color',
      'rgb(255, 255, 144)',
    );
  const borders = await marked.evaluateAll((cells) =>
    cells.map((cell) => {
      const ring = getComputedStyle(cell, '::after');
      return [ring.borderLeft, ring.borderTopWidth, ring.borderBottomWidth];
    }),
  );
  expect(borders.every(([side]) => side === '2px solid rgb(26, 27, 34)')).toBe(
    true,
  );
  expect(borders[0]?.[1]).toBe('2px');
  expect(borders.at(-1)?.[2]).toBe('2px');
  await page.screenshot({
    path: info.outputPath('calendar-today-1440.png'),
    fullPage: true,
  });
});
