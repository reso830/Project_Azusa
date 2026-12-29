import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedBacklog } from '../support/backlog-browser-fixture';
import { workItemRequest } from '../support/work-items-browser-fixture';

const widths = [1440, 1024, 768];
const fits = async (page: Page, width: number) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  );

test('Dependency surfaces: board lane, lines, menus, checks, dialogs and sections', async ({
  page,
  request,
}, info) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(240000);
  const f = await seedBacklog(request, 'Dependency visual');
  const snap = (name: string) =>
    page.screenshot({ path: info.outputPath(name + '.png') });
  const card = (key: string) => page.locator('[data-key="' + key + '"]');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  let externalId = '';
  try {
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.upcoming.id,
      toWorkItemId: f.story.id,
    });
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.stretch.id,
      toWorkItemId: f.blocked.id,
    });
    const created = await workItemRequest<{
      externalDependency: { id: string };
    }>(request, 'external-dependencies', 'POST', {
      trainId: f.train.id,
      piId: f.pi.id,
      boardTeamId: f.team.id,
      title: 'Card network certification',
      provider: 'Compliance',
      expectedDate: f.day(16),
      workItemIds: [f.story.id],
    });
    externalId = created.externalDependency.id;
    await page.addInitScript(
      (f) => {
        sessionStorage.setItem('azusa:launch-handled', '1');
        localStorage.setItem(
          'azusa:active-context:v1',
          JSON.stringify({
            teamId: f.team.id,
            piId: f.pi.id,
            trainId: f.train.id,
            explicit: true,
          }),
        );
      },
      { team: f.team, pi: f.pi, train: f.train },
    );

    await page.goto('/');
    await expect(card(f.story.workItemKey)).toBeVisible();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(card(f.story.workItemKey)).toBeVisible();
      expect(
        await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ]),
      ).toEqual([width, 900]);
      await snap('board-' + width);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('[title="External dependencies"]')).toHaveCSS(
      'height',
      '200px',
    );
    const tracker = page.locator('[data-tracker]');
    await expect(tracker).toHaveCSS('height', '92px');
    await expect(tracker.locator('header')).toHaveCSS('height', '22px');
    await expect(tracker.locator('header')).toHaveCSS(
      'background-color',
      'rgb(237, 234, 228)',
    );
    await expect(button('Lines All')).toHaveCSS('width', '184px');
    await expect(
      page
        .locator('[data-line="same_feature"], [data-line="cross_scope"]')
        .first(),
    ).toBeAttached();
    await expect(page.locator('[data-line="late"]').first()).toBeAttached();

    await button('Lines All').click();
    await expect(
      page.getByRole('listbox', { name: 'Dependency lines' }),
    ).toBeVisible();
    await snap('lines-menu');
    await page.getByRole('option', { name: /^Selected card/ }).click();
    await card(f.story.workItemKey).locator('header').click();
    await expect(card(f.story.workItemKey).locator('..')).toHaveCSS(
      'outline',
      '2px solid rgb(224, 127, 36)',
    );
    await snap('selected-card');
    await page.getByRole('heading', { name: 'Team PI board' }).click();

    await button('Legend').click();
    await expect(
      page.getByText('Delivery flow (feature colour)'),
    ).toBeVisible();
    await snap('legend');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /Plan checks/ }).click();
    const checks = page.getByRole('dialog', { name: /Plan checks/ });
    await expect(checks.locator('dt')).toHaveCount(3);
    await expect(checks.locator('dl')).toHaveCSS(
      'background-color',
      'rgb(244, 241, 236)',
    );
    await snap('plan-checks');
    await page.keyboard.press('Escape');

    // Board 1g: one ink + New button with a 280px menu of three rows.
    await expect(button('+ New')).toHaveCSS(
      'background-color',
      'rgb(26, 27, 34)',
    );
    const menu = page.getByRole('menu', { name: 'New' });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await button('+ New').click();
      await expect(menu.getByRole('menuitem')).toHaveText([
        'Work item',
        'Buffer',
        'Dependency',
      ]);
      await expect(menu).toHaveCSS('width', '280px');
      await expect(menu.getByRole('menuitem').first()).toHaveCSS(
        'height',
        '46px',
      );
      const [a, b] = [
        (await button('+ New').boundingBox())!,
        (await menu.boundingBox())!,
      ];
      expect(b.x + b.width).toBeCloseTo(a.x + a.width, 0);
      await snap('add-menu-' + width);
      await page.getByRole('heading', { name: 'Team PI board' }).click();
      await expect(menu).toBeHidden();
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('[data-line-hit]').first()).toHaveCSS(
      'stroke-width',
      '12px',
    );

    const from = card(f.story.workItemKey);
    await from.scrollIntoViewIfNeeded();
    await from.hover();
    const anchors = from.locator('..').locator('[class*="anchor"]');
    await expect(anchors).toHaveCount(8);
    await expect(anchors.first()).toHaveCSS('width', '7px');
    const a = (await anchors.nth(7).boundingBox())!;
    const to = (await card(f.blocked.workItemKey).boundingBox())!;
    await page.mouse.move(a.x + 3, a.y + 3);
    await page.mouse.down();
    await page.mouse.move(to.x + 100, to.y + 60, { steps: 10 });
    await page.mouse.up();
    const confirm = page.getByRole('dialog', { name: 'Add dependency?' });
    await expect(confirm).toBeVisible();
    await expect(
      confirm.getByText(f.feature.featureKey, { exact: false }).first(),
    ).toBeVisible();
    await expect(
      confirm.getByRole('button', { name: /Swap/ }).locator('svg'),
    ).toBeVisible();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(confirm).toHaveCSS('width', '520px');
      await fits(page, width);
      await snap('add-dependency-confirm-' + width);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await confirm.getByRole('button', { name: 'Cancel' }).click();

    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.story.id,
      toWorkItemId: f.blocked.id,
    });
    await page.goto('/work-items/' + f.story.id);
    const section = page.locator(
      'section[aria-labelledby="dependencies-heading"]',
    );
    await expect(
      section.getByRole('group', { name: 'Predecessor', exact: true }).first(),
    ).toBeVisible();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await fits(page, width);
      await expect(
        section.getByText('Predecessors', { exact: true }),
      ).toBeVisible();
      await expect(
        section.getByText('Successors', { exact: true }),
      ).toBeVisible();
      await expect(
        section.getByText('External', { exact: true }),
      ).toBeVisible();
      const rows = section.getByRole('group');
      await expect(section.locator('small')).toHaveCount(0);
      await expect(
        section.getByRole('button', {
          name: 'Card network certification',
          exact: true,
        }),
      ).toHaveCSS('white-space', 'nowrap');
      // One ID link and one name button per row: no pencil and no ×.
      await expect(rows.getByRole('link')).toHaveCount(2);
      await expect(rows.getByRole('button')).toHaveCount(2);
      const titles = await rows
        .getByRole('button')
        .evaluateAll((names) =>
          names.map((a) => a.getBoundingClientRect().left),
        );
      expect(titles[0]).toEqual(titles[1]);
      await snap('work-item-' + width);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(section.locator('[data-removed]').first()).toHaveCSS(
      'min-height',
      '34px',
    );
    // Boards 1.4, 1.4.1 and 1.4.2.
    const swapName = 'Swap predecessor and successor';
    async function shape(dialog: Locator, name: string, wide = 520) {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await expect(dialog).toHaveCSS('width', wide + 'px');
        await expect(dialog).toHaveCSS('border-radius', '16px');
        await expect(dialog).toHaveCSS('padding', '22px 24px');
        await expect(dialog.getByRole('heading')).toHaveCSS(
          'font-size',
          '20px',
        );
        await expect(dialog.locator('footer button').last()).toHaveCSS(
          'height',
          '44px',
        );
        expect(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await fits(page, width);
        await snap(name + '-' + width);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    await button('+ Add link').click();
    const add = page.getByRole('dialog', { name: 'Add dependency' });
    const search = add.getByRole('searchbox');
    await expect(search.locator('..')).toHaveCSS('height', '40px');
    const restingHeight = await add.evaluate((dialog) => dialog.clientHeight);
    await search.fill('a');
    const results = add.getByRole('listbox', { name: 'Matching work items' });
    await expect(results).toBeVisible();
    await expect(results.locator('..')).toHaveCSS('position', 'fixed');
    expect(await add.evaluate((dialog) => dialog.clientHeight)).toEqual(
      restingHeight,
    );
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const field = await search.locator('..').boundingBox();
          const menu = await results.locator('..').boundingBox();
          return (
            field &&
            menu &&
            Math.max(
              Math.abs(menu.x - field.x),
              Math.abs(menu.width - field.width),
              Math.abs(menu.y - (field.y + field.height + 4)),
            )
          );
        })
        .toBeLessThan(1);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await search.fill('Improve order');
    await expect(add.getByRole('option').first()).toBeVisible();
    await shape(add, 'add-search');
    await search.fill(f.lite.workItemKey);
    await add.getByRole('option').click();
    await expect(
      add.getByRole('button', { name: 'Add dependency' }),
    ).toBeEnabled();
    await shape(add, 'add-picked');
    await add.getByRole('radio', { name: 'External' }).click();
    await expect(add.getByRole('radiogroup')).toHaveCSS('width', '266px');
    await shape(add, 'add-external');
    await add.getByRole('button', { name: 'New outside need' }).click();
    await add.getByLabel(/needed$/).fill('Wallet sandbox merchant ID');
    await expect(add.getByLabel('Provider')).toHaveCSS('height', '40px');
    // Before the story's Sprint once swapped, so the note shows.
    await add.getByLabel('Provider').fill('Acquirer');
    await add.getByLabel(/^Expected/).fill(f.day(16));
    await expect(
      add.getByText(/^The predecessor finishes after/),
    ).toBeVisible();
    await shape(add, 'add-new-need');
    await add.getByRole('button', { name: swapName }).click();
    await shape(add, 'add-swapped');
    await page.keyboard.press('Escape');

    const edit = page.getByRole('dialog', { name: /^Edit dependency/ });
    await section
      .getByRole('button', { name: 'Card network certification', exact: true })
      .click();
    await expect(edit.getByRole('button', { name: 'Mark arrived' })).toHaveCSS(
      'height',
      '36px',
    );
    await shape(edit, 'edit-external');
    await edit.getByRole('button', { name: swapName }).click();
    await shape(edit, 'edit-external-swapped');
    await edit.getByRole('button', { name: swapName }).click();
    await edit.getByRole('button', { name: 'Delete dependency' }).click();
    const remove = page.getByRole('dialog', {
      name: 'Delete this dependency?',
    });
    await shape(remove, 'delete', 460);
    await remove.getByRole('button', { name: 'Cancel' }).click();
    await edit.getByRole('button', { name: 'Cancel' }).click();
    await section
      .getByRole('button', { name: f.upcoming.title, exact: true })
      .click();
    await expect(edit.getByLabel(/^Display name/)).toBeVisible();
    await expect(
      edit.getByText(/^The predecessor finishes after/),
    ).toBeVisible();
    await shape(edit, 'edit-internal');
    await edit.getByRole('button', { name: 'Cancel' }).click();

    await page.goto('/features/' + f.feature.id);
    await expect(page.getByRole('heading', { name: 'Linked' })).toBeVisible();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await fits(page, width);
      await snap('feature-' + width);
    }
  } finally {
    if (externalId) {
      const { externalDependencies } = await workItemRequest<{
        externalDependencies: {
          id: string;
          mutationVersion: number;
          linkedWorkItems: { id: string }[];
          linkedRisks: { id: string }[];
        }[];
      }>(request, 'external-dependencies?trainId=' + f.train.id);
      for (const e of externalDependencies)
        await workItemRequest(
          request,
          'external-dependencies/' + e.id,
          'DELETE',
          {
            expectedMutationVersion: e.mutationVersion,
            expectedLinkedWorkItemIds: e.linkedWorkItems.map((i) => i.id),
            expectedLinkedRiskIds: e.linkedRisks.map((r) => r.id),
            confirmed: true,
          },
        );
    }
    await f.cleanup(request);
  }
});
