import { test, expect } from '@playwright/test';
import { seedBacklog } from '../support/backlog-browser-fixture';
import {
  chooseOption,
  workItemRequest,
} from '../support/work-items-browser-fixture';
import AxeBuilder from '@axe-core/playwright';
import type { TeamPiBoardView } from '@/domain/pi-board';
test('board planning, drag persistence, checks, Filters, resizing and Buffer lifecycle', async ({
  page,
  request,
}, info) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(260000);
  const f = await seedBacklog(request, 'Board journeys');
  const [location] = await workItemRequest<{ id: string }[]>(
    request,
    'organization/locations',
  );
  const member = await workItemRequest<{ id: string }>(
    request,
    'organization/members',
    'POST',
    {
      teamId: f.team.id,
      locationId: location!.id,
      fullName: 'Mina Park',
      initials: 'MP',
      role: 'Team member',
    },
  );
  await workItemRequest(request, 'capacity/team-settings', 'PATCH', {
    teamId: f.team.id,
    seedNormalizedVelocity: 0.3,
  });
  const read = () =>
    workItemRequest<TeamPiBoardView>(
      request,
      'pi-board?teamId=' + f.team.id + '&piId=' + f.pi.id,
    );
  const card = (key: string) => page.locator('[data-key="' + key + '"]');

  try {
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
    const current = card(f.story.workItemKey);
    await expect(current).toBeVisible();
    for (const width of [1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 900 });
      const issues = (await new AxeBuilder({ page }).analyze()).violations;
      expect(
        issues.map((v) => [
          v.id,
          v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
        ]),
      ).toEqual([]);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await expect(
      page.getByRole('separator', { name: 'Resize External dependencies' }),
    ).toBeVisible();
    await button('+ New').click();
    await page
      .getByRole('menuitem', { name: 'Work item', exact: true })
      .click();
    const create = page.getByRole('dialog', { name: 'New work item' });
    await expect(create).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(create).toBeHidden();
    await button('Filters').click();
    const laneSave = Promise.withResolvers<void>();
    await page.route(
      '**/api/pi-board/lanes?*',
      async (route) => {
        await laneSave.promise;
        await route.continue();
      },
      { times: 1 },
    );
    const saveStarted = page.waitForRequest((r) =>
      r.url().includes('/pi-board/lanes?'),
    );
    await page
      .getByRole('separator', { name: /Resize/ })
      .first()
      .press('ArrowDown');
    await saveStarted;
    await page.getByRole('button', { name: /^View Stories/ }).click();

    await page.getByRole('button', { name: /^Features One card/ }).click();
    await expect(
      page.getByRole('link', { name: new RegExp(f.feature.name) }),
    ).toBeVisible();
    laneSave.resolve();
    await expect(
      page.locator('[data-pi-board-viewport] [aria-busy="true"]'),
    ).toHaveCount(0);
    await expect(button('View Features')).toBeVisible();
    await button('View Features').click();
    await page.getByRole('button', { name: /^Stories Every story/ }).click();
    await page.getByRole('button', { name: /^Highlight/ }).click();
    await page.getByLabel(f.feature.name).check();
    await page.keyboard.press('Escape');
    await expect(button('View Stories')).toBeVisible();
    await expect(card(f.blocked.workItemKey).locator('..')).toHaveCSS(
      'opacity',
      '0.35',
    );
    await page.getByRole('button', { name: /^Highlight/ }).click();
    await button('Clear highlight').click();
    await page.getByRole('heading', { name: 'Team PI board' }).click();
    await expect(button('Clear highlight')).toBeHidden();
    await button('Filters').click();
    await button('Legend').click();
    await expect(page.getByText('Categories', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Plan checks/ }).click();
    await page
      .getByRole('button', { name: /Locate/ })
      .first()
      .click();
    const scroll = page
      .locator('[data-pi-board-viewport] > div')
      .filter({ has: current });
    await button('Fit').click();
    await button('Zoom to Sprint Sprint prefill').click();
    await expect(button('100%')).toBeVisible();
    await expect
      .poll(() =>
        scroll.evaluate((el) =>
          Math.abs(el.scrollLeft - (795 - (el.clientWidth - 44) / 2)),
        ),
      )
      .toBeLessThan(1);
    await button('Back to Fit').click();
    await expect(page.locator('[data-compact=true]')).toBeVisible();
    expect(await scroll.evaluate((el) => el.scrollLeft)).toBe(0);
    await page.getByRole('button', { name: /^\d+%$/ }).click();
    const open = button('Open ' + f.story.workItemKey);
    await open.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(current.getByRole('tooltip')).toContainText('Unassigned');
    const loadToggle = page
      .getByRole('button', { pressed: false })
      .filter({ hasText: '/' })
      .first();
    await expect(loadToggle).toHaveAccessibleDescription(
      'Committed + Stretch vs Capacity. Click to toggle to percentage',
    );
    await loadToggle.click();
    const percentToggle = page
      .getByRole('button', { pressed: true })
      .filter({ hasText: /%|—/ })
      .first();
    await expect(percentToggle).toHaveAccessibleDescription(
      'Committed + Stretch vs Capacity. Click to toggle to SP',
    );
    await percentToggle.click();
    const initial = await read();
    const story = async () =>
      (await read()).workItems.find((c) => c.id === f.story.id)!;
    const other = initial.workItems.find((c) => c.id === f.blocked.id)!;
    async function drag(dx: number, dy: number, locator = current) {
      await expect(scroll).toHaveAttribute('aria-busy', 'false');
      await locator.scrollIntoViewIfNeeded();
      const box = (await locator.boundingBox())!;
      const x = box.x + 32,
        y = box.y + 12;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 12 });
      await page.mouse.up();
    }
    const first = await story();
    const rank = async () =>
      (
        await workItemRequest<import('@/domain/backlog').TeamBacklogView>(
          request,
          'backlog?teamId=' + f.team.id + '&piId=' + f.pi.id,
        )
      ).sections
        .flatMap((s) => s.items)
        .find((i) => i.id === f.story.id)!.backlogRank;
    const originalRank = await rank();
    await drag(10, 0);
    await expect
      .poll(async () => (await story()).placement.xPx)
      .toBe(first.placement.xPx + 10);
    await page.reload();
    await expect(current).toBeVisible();
    expect(await rank()).toBe(originalRank);
    expect((await story()).placement.xPx).toBe(first.placement.xPx + 10);
    for (const row of [f.endedA, f.closed]) {
      const ended = card(row.workItemKey);
      const saved = async () =>
        (await read()).workItems.find((i) => i.id === row.id)!;
      const x = (await saved()).placement.xPx;
      await drag(5, 0, ended);
      await expect.poll(async () => (await saved()).placement.xPx).toBe(x + 5);
      await drag(590 - x, 0, ended);
      if (row === f.endedA) await button('Cancel').click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect((await saved()).sprintId).toBe(f.ended.id);
    }
    await drag(-140 - (await story()).placement.xPx, 0);
    expect((await story()).placement.xPx).toBe(first.placement.xPx + 10);
    await drag(-80 - (await story()).placement.xPx, 0);
    await expect.poll(async () => (await story()).placement.xPx).toBe(0);
    expect(
      (await read()).workItems.find((c) => c.id === other.id)!.placement,
    ).toEqual({ ...other.placement, isAutoPlaced: false });
    const dialog = page.getByRole('dialog');
    for (const confirm of [false, true]) {
      await drag(414 - (await story()).placement.xPx, 0);
      await expect(dialog).toContainText('a stretch?');
      await expect(dialog).toContainText('planned but not committed');
      await expect(dialog).not.toContainText('→');
      await page.screenshot({ path: info.outputPath('stretch.png') });
      await button(confirm ? 'Make stretch' : 'Cancel').click();
      await expect(dialog).toBeHidden();
    }
    await expect
      .poll(async () => (await story()).commitmentType)
      .toBe('stretch');
    await drag(-160, 0);
    await expect(dialog).toContainText('Commit');
    await button('Commit').click();
    await expect
      .poll(async () => (await story()).commitmentType)
      .toBe('committed');
    await drag(320, 0);
    await button('Cancel').click();
    expect((await story()).sprintId).toBe(f.sprint.id);
    await drag(320, 0);
    await expect(dialog).toContainText('Move');
    await expect(dialog).toContainText('moves from');
    await expect(dialog.getByText(/SP →/)).toHaveCount(2);
    await page.screenshot({ path: info.outputPath('move.png') });
    await dialog.getByRole('button', { name: /^Move to / }).click();
    await expect.poll(async () => (await story()).sprintId).toBe(f.future.id);
    await button('Open ' + f.story.workItemKey).click();
    await expect(dialog).toBeVisible();
    await chooseOption(dialog, 'Commitment', 'Stretch');
    await expect
      .poll(async () => (await story()).placement.isAutoPlaced)
      .toBe(true);
    await chooseOption(dialog, 'Commitment', 'Committed');
    await expect
      .poll(async () => (await story()).commitmentType)
      .toBe('committed');
    await chooseOption(dialog, 'Sprint', /Sprint prefill/);
    await expect.poll(async () => (await story()).sprintId).toBe(f.sprint.id);
    await button('Close work item').click();
    const grip = page.getByRole('separator', { name: /Resize/ }).first();
    await expect(grip).toHaveAttribute('aria-disabled', 'false');
    const start = Number(await grip.getAttribute('aria-valuenow'));
    await grip.press('Shift+ArrowDown');
    await expect(grip).toHaveAttribute('aria-valuenow', String(start + 64));
    await grip.scrollIntoViewIfNeeded();
    const box = (await grip.boundingBox())!;
    await page.mouse.move(150, box.y + 4);
    await page.mouse.down();
    await page.mouse.move(150, box.y - 12, { steps: 3 });
    await page.mouse.up();
    await expect
      .poll(async () => (await read()).lanes[0]?.savedHeightPx)
      .toBe(start + 48);
    await page.reload();
    await expect(grip).toHaveAttribute('aria-valuenow', String(start + 48));
    const before = (await read()).sprints[1]!.plannedSp;
    await button('+ New').click();
    await page.getByRole('menuitem', { name: 'Buffer', exact: true }).click();
    await expect(dialog.getByLabel('Title')).toBeFocused();
    await expect(dialog.getByLabel('Title')).toHaveValue('Bugfix buffer');
    await expect(dialog.getByLabel('Held by')).toHaveValue('');
    await page.screenshot({ path: info.outputPath('add-buffer.png') });
    await dialog.getByLabel('Title').fill('Reserve testing');
    const category = dialog.getByLabel('Category');
    await category.selectOption({ index: 1 });
    await expect(dialog.getByLabel('Title')).toHaveValue('Reserve testing');
    await dialog.getByLabel('Story Points', { exact: true }).fill('4');
    await button('Add buffer').click();
    await expect
      .poll(async () => (await read()).sprints[1]!.plannedSp)
      .toBe(before + 4);
    await expect(button('Reserve testing')).toBeEnabled();
    await page.getByRole('button', { name: /Plan checks/ }).click();
    const issue = (await read()).planChecks.find(
      (c) => c.kind === 'load' && c.sprintId === f.sprint.id,
    )!;
    await expect(dialog).toContainText(issue.message);
    await page.keyboard.press('Escape');
    await button('Reserve testing').click();
    await category.selectOption({ index: 0 });
    await expect(dialog.getByLabel('Title')).toHaveValue('Reserve testing');
    await dialog.getByLabel('Title').fill('Reserve fixes');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(button('Reserve fixes')).toBeVisible();
    const buffer = (await read()).buffers[0]!;
    await drag(
      560 - buffer.placement.xPx,
      0,
      button('Reserve fixes').locator('..'),
    );
    await expect(dialog).toContainText('Move Reserve fixes');
    await dialog.getByRole('button', { name: /^Move to / }).click();
    await expect
      .poll(async () => (await read()).buffers[0]?.iterationId)
      .toBe(f.future.id);
    await button('Reserve fixes').click();
    const sprintPicker = dialog.getByRole('combobox', {
      name: 'Move buffer to Sprint',
    });
    await expect(sprintPicker.locator('option:checked')).toHaveText(
      'Sprint upcoming',
    );
    await sprintPicker.focus();
    await sprintPicker.press('ArrowDown');
    await expect(dialog).toContainText('Move Reserve fixes');
    await dialog.getByRole('button', { name: /^Move to / }).press('Enter');
    await expect
      .poll(
        async () =>
          (await read()).buffers.find((c) => c.id === buffer.id)?.iterationId,
      )
      .toBe(f.sprint.id);
    await button('Reserve fixes').click();
    await button('Delete buffer').click();
    await button('Delete buffer').click();
    await expect(button('Reserve fixes')).toHaveCount(0);
    await page.goto('/glossary#load');
    await expect(
      page.getByRole('main').getByRole('link', { name: /Team PI board/ }),
    ).toHaveAttribute('href', '/');
  } finally {
    for (const c of (await read()).buffers)
      await workItemRequest(
        request,
        'pi-board/buffers/' +
          c.id +
          '?expectedMutationVersion=' +
          c.mutationVersion,
        'DELETE',
      );
    await workItemRequest(
      request,
      'organization/members/' + member.id,
      'DELETE',
    );
    await f.cleanup(request);
  }
});

test('Team buffers lane supports keyboard resize and feeds live Planned SP', async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
  const f = await seedBacklog(request, 'Buffer only');
  const teamId = f.adjacent.id,
    piId = f.pi.id;
  const [location] = await workItemRequest<{ id: string }[]>(
    request,
    'organization/locations',
  );
  const member = await workItemRequest<{ id: string }>(
    request,
    'organization/members',
    'POST',
    {
      teamId,
      locationId: location!.id,
      fullName: 'Buffer holder',
      initials: 'BH',
      role: 'Team member',
    },
  );
  const query = new URLSearchParams({ teamId, piId }).toString();
  const read = () =>
    workItemRequest<TeamPiBoardView>(request, 'pi-board?' + query);
  try {
    await page.addInitScript(
      (ctx) => {
        sessionStorage.setItem('azusa:launch-handled', '1');
        localStorage.setItem('azusa:active-context:v1', JSON.stringify(ctx));
      },
      { teamId, piId, trainId: f.train.id, explicit: true },
    );
    await page.goto('/');
    await expect(page.getByText(/No participating Projects/)).toBeVisible();
    const projects = page
      .getByRole('main')
      .getByRole('link', { name: 'Projects & features' });
    await expect(projects).toHaveAttribute('href', '/projects');
    await page.getByRole('button', { name: '+ New', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Buffer', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Story Points', { exact: true })
      .fill('7');
    await page.getByRole('button', { name: 'Add buffer' }).click();
    const grip = page.getByRole('separator', { name: 'Resize Team buffers' });
    await expect(grip).toBeVisible();
    await expect(projects).toBeVisible();
    const height = Number(await grip.getAttribute('aria-valuenow'));
    await grip.press('Shift+ArrowDown');
    await expect(grip).toHaveAttribute('aria-valuenow', String(height + 64));
    await grip.press('Shift+ArrowUp');
    await expect(grip).toHaveAttribute('aria-valuenow', String(height));
    expect((await read()).sprints[1]?.plannedSp).toBe(7);
    // Simulate the source Sprint ending with just one eligible destination.
    const board = await read();
    const buffer = board.buffers[0]!;
    expect(buffer.holder).toBeNull();
    await page.route(
      '**/api/pi-board?*',
      (route) =>
        route.fulfill({
          json: {
            ...board,
            sprints: board.sprints.map((s) => ({
              ...s,
              isEnded: s.iterationId === buffer.iterationId || s.isEnded,
              isStarted: s.iterationId === f.empty.id,
            })),
          },
        }),
      { times: 1 },
    );
    await page.reload();
    await page
      .getByRole('button', { name: buffer.title, exact: true })
      .press('Enter');
    const picker = page.getByRole('combobox', {
      name: 'Move buffer to Sprint',
    });
    await expect(picker).toBeEnabled();
    await expect(picker.getByRole('option')).toHaveCount(2);
    await picker.press('ArrowDown');
    await page.getByRole('button', { name: /^Move to / }).press('Enter');
    await expect
      .poll(
        async () =>
          (await read()).buffers.find((c) => c.id === buffer.id)?.iterationId,
      )
      .toBe(f.future.id);
    await page.getByRole('button', { name: /^PI: .*Switch PI/ }).click();
    await page.getByRole('menuitemradio', { name: /^PI next\b/ }).click();
    await expect(
      page.getByRole('link', { name: 'Settings → Iterations' }),
    ).toHaveAttribute('href', '/settings/organization/iterations');
    await page.goto('/capacity?' + query);
    await expect(
      page
        .getByRole('row', { name: /^Planned SP/ })
        .locator('td strong')
        .first(),
    ).toContainText('7');
    await workItemRequest(request, 'work-items/' + f.defect.id, 'PATCH', {
      piId,
      sprintId: f.future.id,
      sizeSp: 8,
    });
    await page.goto(
      '/capacity?' + new URLSearchParams({ teamId: f.team.id, piId }),
    );
    // 15 ended + 18 current + 5 upcoming Story points and 8 Bug points.
    await expect(
      page
        .getByRole('row', { name: /^Planned SP/ })
        .locator('td strong')
        .first(),
    ).toContainText('46');
  } finally {
    for (const c of (await read()).buffers)
      await workItemRequest(
        request,
        'pi-board/buffers/' +
          c.id +
          '?expectedMutationVersion=' +
          c.mutationVersion,
        'DELETE',
      );
    await workItemRequest(
      request,
      'organization/members/' + member.id,
      'DELETE',
    );
    await f.cleanup(request);
  }
});
