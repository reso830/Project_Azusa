import { test, expect, type Page } from '@playwright/test';
import { seedBacklog } from '../support/backlog-browser-fixture';
import { workItemRequest } from '../support/work-items-browser-fixture';

const widths = [1440, 1024, 768];
const fits = async (page: Page, width: number) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  );

test('F010 dependency surfaces: board lane, lines, menus, checks, dialogs and sections', async ({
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

    await button('+ Work item').click();
    await expect(
      page.getByRole('menuitem', { name: 'External dependency' }),
    ).toBeVisible();
    await snap('add-menu');
    await page.keyboard.press('Escape');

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
    await expect(confirm).toHaveCSS('width', '520px');
    await expect(
      confirm.getByText(f.feature.featureKey, { exact: false }).first(),
    ).toBeVisible();
    await expect(
      confirm.getByRole('button', { name: /Swap/ }).locator('svg'),
    ).toBeVisible();
    await snap('add-dependency-confirm');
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
      const rows = section.getByRole('group');
      await expect(section.locator('small')).toHaveCount(0);
      await expect(
        section.getByRole('button', {
          name: 'Card network certification',
          exact: true,
        }),
      ).toHaveCSS('white-space', 'nowrap');
      await expect(
        rows.getByRole('button', { name: /Edit dependency/ }),
      ).toHaveCount(0);
      await expect(
        rows.getByRole('button', { name: /Remove dependency/ }),
      ).toHaveCount(2);
      const titles = await rows
        .getByRole('link')
        .evaluateAll((links) =>
          links.map((a) => a.getBoundingClientRect().left),
        );
      expect(titles[0]).toEqual(titles[1]);
      await snap('work-item-' + width);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(section.locator('[data-removed]').first()).toHaveCSS(
      'min-height',
      '34px',
    );
    await button('+ Add link').click();
    const add = page.getByRole('dialog', { name: 'Add dependency' });
    await expect(add).toHaveCSS('width', '560px');
    await snap('add-dependency-dialog');
    await add.getByRole('radio', { name: 'External' }).click();
    await snap('add-dependency-external');
    await page.keyboard.press('Escape');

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
            confirmed: true,
          },
        );
    }
    await f.cleanup(request);
  }
});
