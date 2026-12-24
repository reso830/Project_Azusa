import {
  test,
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seedBacklog } from '../support/backlog-browser-fixture';
import {
  seedWorkItems,
  workItemAction,
  workItemRequest,
} from '../support/work-items-browser-fixture';
import type { TeamPiBoardView } from '@/domain/pi-board';

type Fixture = Awaited<ReturnType<typeof seedBacklog>>;
type External = {
  id: string;
  mutationVersion: number;
  linkedWorkItems: { id: string }[];
};

async function dropExternals(request: APIRequestContext, trainId: string) {
  const { externalDependencies } = await workItemRequest<{
    externalDependencies: External[];
  }>(request, 'external-dependencies?trainId=' + trainId);
  for (const e of externalDependencies)
    await workItemRequest(request, 'external-dependencies/' + e.id, 'DELETE', {
      expectedMutationVersion: e.mutationVersion,
      expectedLinkedWorkItemIds: e.linkedWorkItems.map((i) => i.id),
      confirmed: true,
    });
}

async function axe(page: Page) {
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const issues = (await new AxeBuilder({ page }).analyze()).violations;
    expect(
      issues.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => n.target)]),
    ).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function context(page: Page, f: Fixture) {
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
}

test('Work Item dependencies: add, cycle guard, external lifecycle, remove and Duplicate', async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(200000);
  const f = await seedBacklog(request, 'Dependency item');
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  try {
    await context(page, f);
    await page.goto('/work-items/' + f.upcoming.id);
    const section = page.locator(
      'section[aria-labelledby="dependencies-heading"]',
    );
    await expect(section.getByText('No dependencies')).toBeVisible();

    await button('+ Add link').click();
    let dialog = page.getByRole('dialog', { name: 'Add dependency' });
    await dialog.getByRole('searchbox').fill(f.story.workItemKey);
    await dialog
      .getByRole('button', { name: new RegExp(f.story.workItemKey) })
      .click();
    await dialog.getByLabel('Name (optional)').fill('Card storage first');
    await dialog.getByRole('button', { name: 'Add dependency' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      section.getByRole('group', { name: 'Predecessor', exact: true }).first(),
    ).toBeVisible();
    await expect(
      section.getByRole('link', { name: f.story.title, exact: true }),
    ).toBeVisible();
    await expect(button('+ Add link')).toBeFocused();

    // The reverse direction would close a loop, so the candidate is disabled.
    await button('+ Add link').click();
    dialog = page.getByRole('dialog', { name: 'Add dependency' });
    await dialog.getByRole('radio', { name: 'Needed by' }).click();
    await dialog.getByRole('searchbox').fill(f.story.workItemKey);
    const looped = dialog.getByRole('button', {
      name: new RegExp(f.story.workItemKey),
    });
    await expect(looped).toBeDisabled();
    await expect(looped).toContainText('Would create a cycle');

    await dialog.getByRole('radio', { name: 'External' }).click();
    await expect(
      dialog.getByRole('radio', { name: 'Needed by' }),
    ).toBeDisabled();
    await dialog.getByLabel('What').fill('3DS sandbox access');
    await dialog.getByLabel('Who owns it').fill('Acquirer');
    await dialog.getByLabel('Expected by').fill(f.day(16));
    await dialog.getByRole('button', { name: 'Add dependency' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      section.getByText('3DS sandbox access', { exact: true }),
    ).toBeVisible();
    await axe(page);

    await section
      .getByRole('button', { name: '3DS sandbox access', exact: true })
      .click();
    const edit = page.getByRole('dialog', { name: 'Edit external dependency' });
    await edit.getByRole('button', { name: 'Mark arrived' }).click();
    await expect(
      edit.getByRole('button', { name: 'Reopen as upcoming' }),
    ).toBeVisible();
    const detail = await workItemRequest<{
      state: { id: string } | null;
      isBlocked: boolean;
    }>(request, 'work-items/' + f.upcoming.id);
    expect(detail.isBlocked).toBe(false);
    await edit.getByRole('button', { name: 'Delete' }).click();
    const remove = page.getByRole('dialog', {
      name: 'Delete external dependency?',
    });
    await expect(
      remove.getByRole('list', { name: 'Affected work items' }),
    ).toContainText(f.upcoming.workItemKey);
    await remove.getByRole('button', { name: 'Delete' }).click();
    await expect(remove).toBeHidden();
    await expect(
      section.getByText('3DS sandbox access', { exact: true }),
    ).toBeHidden();

    // Search reaches other ARTs.
    const remote = await workItemRequest<{ id: string; workItemKey: string }>(
      request,
      'work-items',
      'POST',
      {
        categoryId: f.targetFull.id,
        projectId: f.targetProject.id,
        teamId: f.remote.id,
        title: 'Remote ledger export',
      },
    );
    await button('+ Add link').click();
    dialog = page.getByRole('dialog', { name: 'Add dependency' });
    await dialog.getByRole('searchbox').fill('Remote ledger');
    const found = dialog.getByRole('button', {
      name: new RegExp(remote.workItemKey),
    });
    await expect(found).toContainText('Remote');
    await found.click();
    await dialog.getByRole('button', { name: 'Add dependency' }).click();
    await expect(dialog).toBeHidden();
    await expect(section.getByText(remote.workItemKey)).toBeVisible();

    // Duplicate copies dependencies only when asked.
    await workItemAction(page, 'Duplicate');
    let copy = page.getByRole('dialog', { name: 'Duplicate work item' });
    const deps = copy.getByRole('checkbox', { name: 'Dependencies' });
    await expect(deps).not.toBeChecked();
    await deps.check();
    await copy.getByRole('button', { name: 'Duplicate', exact: true }).click();
    await expect(page).toHaveURL(/copyOf=/);
    await expect(
      section.getByRole('group', { name: 'Predecessor', exact: true }).first(),
    ).toBeVisible();
    await expect(section.getByText(remote.workItemKey)).toBeVisible();
    await workItemAction(page, 'Duplicate');
    copy = page.getByRole('dialog', { name: 'Duplicate work item' });
    await copy.getByRole('button', { name: 'Duplicate', exact: true }).click();
    await expect(copy).toBeHidden();
    await expect(section.getByText('No dependencies')).toBeVisible();

    // Removing deletes the relationship from both ends.
    await page.goto('/work-items/' + f.upcoming.id);
    const removeButtons = section.getByRole('button', {
      name: /^Remove dependency/,
    });
    await expect(removeButtons).toHaveCount(2);
    await removeButtons.first().click();
    await expect(removeButtons).toHaveCount(1);
    await removeButtons.first().click();
    await expect(section.getByText('No dependencies')).toBeVisible();
    const story = await workItemRequest<{
      dependencies: { successors: unknown[] };
    }>(request, 'work-items/' + f.story.id);
    // Only the copy still depends on the story.
    expect(
      story.dependencies.successors.map(
        (s) => (s as { workItem: { id: string } }).workItem.id,
      ),
    ).not.toContain(f.upcoming.id);
  } finally {
    await dropExternals(request, f.train.id);
    await f.cleanup(request);
  }
});

test('Team PI board dependencies: lines, External lane, menus, plan checks and drawing', async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(260000);
  const f = await seedBacklog(request, 'Dependency board');
  const read = () =>
    workItemRequest<TeamPiBoardView>(
      request,
      'pi-board?teamId=' + f.team.id + '&piId=' + f.pi.id,
    );
  const card = (key: string) => page.locator('[data-key="' + key + '"]');
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  const lines = (kind?: string) =>
    page.locator(
      kind ? `[data-line="${kind}"]` : '[data-line]:not([data-line="preview"])',
    );
  try {
    // Upcoming lands after the story that needs it: an Order issue and a red line.
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.upcoming.id,
      toWorkItemId: f.story.id,
    });
    await workItemRequest(request, 'external-dependencies', 'POST', {
      trainId: f.train.id,
      piId: f.pi.id,
      boardTeamId: f.team.id,
      title: 'Card network certification',
      provider: 'Compliance',
      landingSprintId: f.future.id,
      workItemIds: [f.story.id],
    });
    // Another Team's item feeds the story: it shows as a read-only mirror.
    const remote = await workItemRequest<{ id: string; workItemKey: string }>(
      request,
      'work-items',
      'POST',
      {
        categoryId: f.full.id,
        projectId: f.project.id,
        teamId: f.adjacent.id,
        title: 'Partner token vault',
        piId: f.pi.id,
        sprintId: f.sprint.id,
      },
    );
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: remote.id,
      toWorkItemId: f.blocked.id,
    });
    await context(page, f);
    await page.goto('/');
    await expect(card(f.story.workItemKey)).toBeVisible();
    await expect(page.getByText('Card network certification')).toBeVisible();
    await expect(
      page.getByRole('separator', { name: 'Resize External dependencies' }),
    ).toBeVisible();
    await expect(lines('late').first()).toBeAttached();
    await axe(page);

    // Keyboard: menus open with Enter, close with Escape, focus returns.
    for (const [name, popup] of [
      ['Lines All', page.getByRole('listbox', { name: 'Dependency lines' })],
      ['+ Work item', page.getByRole('menu', { name: 'Add' })],
    ] as const) {
      await button(name).focus();
      await page.keyboard.press('Enter');
      await expect(popup).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(popup).toBeHidden();
      await expect(button(name)).toBeFocused();
    }

    // Lines dropdown.
    await button('Lines All').click();
    await page.getByRole('option', { name: /^None/ }).click();
    await expect(lines()).toHaveCount(0);
    await button('Lines None').click();
    await page.getByRole('option', { name: /^Selected card/ }).click();
    await expect(lines()).toHaveCount(0);
    await card(f.story.workItemKey).locator('header').click();
    await expect(lines().first()).toBeAttached();
    await expect(card(f.stretch.workItemKey).locator('..')).toHaveCSS(
      'opacity',
      '0.35',
    );
    await page.getByRole('heading', { name: 'Team PI board' }).click();
    await button('Lines Selected card').click();
    await page.getByRole('option', { name: /^All/ }).click();
    await expect(card(f.story.workItemKey).locator('..')).toHaveCSS(
      'outline-style',
      'none',
    );

    // Legend Lines row.
    await button('Legend').click();
    await expect(page.getByText('Late dependency')).toBeVisible();
    await page.keyboard.press('Escape');

    // Highlight fades lines outside the Feature to 25%.
    await button('Filters').click();
    await page.getByRole('button', { name: /^Highlight/ }).click();
    await page.getByLabel(f.feature.name).check();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('g[data-line][opacity="0.25"]').first(),
    ).toBeAttached();
    await expect(
      page.locator('g[data-line][opacity="1"]').first(),
    ).toBeAttached();
    await page.getByRole('button', { name: /^Highlight/ }).click();
    await button('Clear highlight').click();
    await page.getByRole('heading', { name: 'Team PI board' }).click();
    await expect(page.locator('g[data-line][opacity="0.25"]')).toHaveCount(0);
    await button('Filters').click();

    // Plan checks: Order and Cross-team with card locate.
    await page.getByRole('button', { name: /Plan checks/ }).click();
    const checks = page.getByRole('dialog', { name: /Plan checks/ });
    await expect(
      checks.getByText('Order', { exact: true }).first(),
    ).toBeVisible();
    await expect(
      checks.getByText('Cross-team', { exact: true }).first(),
    ).toBeVisible();
    await checks
      .getByRole('button', { name: 'Locate ' + f.story.workItemKey })
      .first()
      .click();
    await expect(button('100%')).toBeVisible();
    await expect(card(f.story.workItemKey).locator('..')).toHaveCSS(
      'outline-color',
      'rgb(224, 127, 36)',
    );
    await expect(
      page.getByRole('button', { name: /Plan checks/ }),
    ).toBeFocused();

    // Tracker edit modal returns focus to the tracker.
    const editTracker = button('Edit Card network certification');
    await editTracker.scrollIntoViewIfNeeded();
    await editTracker.click();
    const trackerModal = page.getByRole('dialog', {
      name: 'Edit external dependency',
    });
    await expect(trackerModal.getByLabel('What')).toHaveValue(
      'Card network certification',
    );
    await page.keyboard.press('Escape');
    await expect(trackerModal).toBeHidden();
    await expect(editTracker).toBeFocused();

    // + Work item menu → External dependency with a required consumer.
    await button('+ Work item').click();
    await page.getByRole('menuitem', { name: 'External dependency' }).click();
    const add = page.getByRole('dialog', { name: 'Add dependency' });
    await expect(
      add.getByRole('button', { name: 'Add dependency' }),
    ).toBeDisabled();
    await add.getByLabel('For work item').selectOption(f.blocked.id);
    await add.getByLabel('What').fill('Merchant certificates');
    await add.getByLabel('Who owns it').fill('Bank partner');
    await add.getByLabel('Landing Sprint').selectOption(f.sprint.id);
    await add.getByRole('button', { name: 'Add dependency' }).click();
    await expect(add).toBeHidden();
    await expect(page.getByText('Merchant certificates')).toBeVisible();

    // Buffers never offer the External dependencies lane.
    await button('+ Buffer').click();
    await expect(
      page
        .getByLabel('Project')
        .locator('option', { hasText: 'External dependencies' }),
    ).toHaveCount(0);
    await page.keyboard.press('Escape');

    // Tracker drag into another Sprint calls move-sprint directly.
    const tracker = page
      .locator('[data-tracker]')
      .filter({ hasText: 'Merchant certificates' });
    await tracker.scrollIntoViewIfNeeded();
    const box = (await tracker.boundingBox())!;
    const moved = page.waitForRequest((r) => r.url().includes('/move-sprint'));
    await page.mouse.move(box.x + 60, box.y + 12);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 14, { steps: 8 });
    await page.mouse.move(box.x + 600, box.y + 14, { steps: 8 });
    await page.mouse.up();
    await moved;
    await expect
      .poll(
        async () =>
          (await read()).externalTrackers.find(
            (t) => t.title === 'Merchant certificates',
          )?.landingSprintId,
      )
      .not.toBe(f.sprint.id);

    // Draw a dependency from an anchor of one card to another card.
    const from = card(f.stretch.workItemKey);
    await from.scrollIntoViewIfNeeded();
    await from.hover();
    const anchor = from.locator('..').locator('[class*="anchor"]').nth(7);
    await expect(anchor).toBeVisible();
    const a = (await anchor.boundingBox())!;
    const to = (await card(f.blocked.workItemKey).boundingBox())!;
    await page.mouse.move(a.x + 3, a.y + 3);
    await page.mouse.down();
    await page.mouse.move(to.x + 100, to.y + 60, { steps: 10 });
    await expect(page.locator('[data-line="preview"]')).toBeAttached();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(
      page.getByRole('dialog', { name: 'Add dependency?' }),
    ).toHaveCount(0);

    await from.hover();
    await page.mouse.move(a.x + 3, a.y + 3);
    await page.mouse.down();
    await page.mouse.move(to.x + 100, to.y + 60, { steps: 10 });
    await page.mouse.up();
    const confirm = page.getByRole('dialog', { name: 'Add dependency?' });
    await expect(
      confirm.getByRole('button', { name: 'Swap predecessor and successor' }),
    ).toBeEnabled();
    await axe(page);
    await confirm.getByRole('button', { name: 'Add dependency' }).click();
    await expect(confirm).toBeHidden();
    await expect
      .poll(async () =>
        (await read()).dependencyLines.some(
          (l) =>
            l.fromNodeId === f.stretch.id && l.toWorkItemId === f.blocked.id,
        ),
      )
      .toBe(true);

    // Drawing the same link again is disabled as a duplicate.
    await from.hover();
    await page.mouse.move(a.x + 3, a.y + 3);
    await page.mouse.down();
    await page.mouse.move(to.x + 100, to.y + 60, { steps: 10 });
    await page.mouse.up();
    await expect(
      confirm.getByText('This dependency already exists.'),
    ).toBeVisible();
    await expect(
      confirm.getByRole('button', { name: 'Add dependency' }),
    ).toBeDisabled();
    await confirm.getByRole('button', { name: 'Cancel' }).click();

    // Mirrors and trackers are predecessor-only: Swap is off, and they are not targets.
    const node = (text: string) =>
      page.locator('.react-flow__node').filter({ hasText: text });
    async function drawFrom(source: Locator, target: Locator) {
      await source.scrollIntoViewIfNeeded();
      await source.hover();
      const start = (await source
        .locator('[class*="anchor"]')
        .nth(7)
        .boundingBox())!;
      const end = (await target.boundingBox())!;
      await page.mouse.move(start.x + 3, start.y + 3);
      await page.mouse.down();
      await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
        steps: 10,
      });
      await page.mouse.up();
    }
    const stretchNode = page
      .locator('.react-flow__node')
      .filter({ has: card(f.stretch.workItemKey) });
    for (const source of [
      node('Card network certification'),
      node('Partner token vault'),
    ]) {
      await drawFrom(source, stretchNode);
      await expect(
        confirm.getByRole('button', { name: 'Swap predecessor and successor' }),
      ).toBeDisabled();
      await confirm.getByRole('button', { name: 'Cancel' }).click();
      await expect(confirm).toBeHidden();
    }
    await drawFrom(stretchNode, node('Card network certification'));
    await expect(confirm).toHaveCount(0);

    // Anchors hide below 75% zoom.
    await button('Fit').click();
    await from.hover();
    await expect(
      from.locator('..').locator('[class*="anchor"]').first(),
    ).toBeHidden();

    // Trackers can move into an Ended Sprint.
    const certification = page
      .locator('[data-tracker]')
      .filter({ hasText: 'Card network certification' });
    await certification.scrollIntoViewIfNeeded();
    const ended = (await page
      .getByText('Sprint ended', { exact: true })
      .boundingBox())!;
    const c = (await certification.boundingBox())!;
    await page.mouse.move(c.x + 30, c.y + 10);
    await page.mouse.down();
    await page.mouse.move(c.x + 20, c.y + 12, { steps: 4 });
    await page.mouse.move(ended.x + 30, c.y + 12, { steps: 12 });
    await page.mouse.up();
    await expect
      .poll(
        async () =>
          (await read()).externalTrackers.find(
            (t) => t.title === 'Card network certification',
          )?.landingSprintId,
      )
      .toBe(f.ended.id);

    // Cross-Team mirror: read-only, opens the source item.
    const mirror = page.locator('[data-key="' + remote.workItemKey + '"]');
    await expect(mirror).toContainText(/Planned on .*Adjacent's board/);
    await expect(mirror.locator('..')).not.toHaveClass(/draggable/);
    await mirror.getByRole('button').click();
    const modal = page.getByRole('dialog', { name: 'Work item details' });
    await expect(modal).toBeVisible();
    const oldViewport = page.viewportSize()!;
    for (const size of [
      { width: 1600, height: 1000 },
      { width: 1024, height: 800 },
    ]) {
      await page.setViewportSize(size);
      const bounds = (await modal.boundingBox())!;
      expect(bounds.width).toBeCloseTo(size.width * 0.88, 0);
      expect(bounds.height).toBeCloseTo(size.height * 0.86, 0);
    }
    await page.setViewportSize(oldViewport);
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // External lane keyboard resize persists.
    await expect(
      page.locator('[data-pi-board-viewport] [aria-busy="true"]'),
    ).toHaveCount(0);
    await page
      .getByRole('separator', { name: 'Resize External dependencies' })
      .press('ArrowDown');
    await expect
      .poll(async () => {
        const lane = (await read()).lanes.find(
          (l) => l.isExternalDependenciesLane,
        );
        return lane && lane.savedHeightPx! > lane.minHeightPx;
      })
      .toBe(true);
    await expect(
      page.getByRole('separator', { name: 'Resize External dependencies' }),
    ).toBeFocused();

    // The Features view draws no dependency lines.
    await button('Filters').click();
    await page.getByRole('button', { name: /^View Stories/ }).click();
    await page.getByRole('button', { name: /^Features One card/ }).click();
    await expect(button('View Features')).toBeVisible();
    await button('+ Work item').click();
    await expect(
      page.getByRole('menuitem', { name: 'External dependency' }),
    ).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-line]')).toHaveCount(0);
    await expect(button('Lines All')).toHaveCount(0);
  } finally {
    await dropExternals(request, f.train.id);
    await f.cleanup(request);
  }
});

test('External dependency lifecycle: landing Sprint, independent edits, two Teams, Removed, conflict and capacity', async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(240000);
  const f = await seedBacklog(request, 'Dependency external');
  const destination = await seedWorkItems(request, 'Retained dependency');
  const board = (teamId: string) =>
    workItemRequest<TeamPiBoardView>(
      request,
      'pi-board?teamId=' + teamId + '&piId=' + f.pi.id,
    );
  const titles = async (teamId: string) =>
    (await board(teamId)).externalTrackers.map((t) => t.title);
  const records = async () =>
    (
      await workItemRequest<{
        externalDependencies: (External & {
          title: string;
          expectedDate: string | null;
          landingSprintId: string | null;
        })[];
      }>(request, 'external-dependencies?trainId=' + f.train.id)
    ).externalDependencies;
  const record = async (title: string) =>
    (await records()).find((r) => r.title === title)!;
  const capacity = () =>
    workItemRequest(
      request,
      'capacity?teamId=' + f.team.id + '&piId=' + f.pi.id,
    );
  try {
    const before = [await capacity(), (await board(f.team.id)).sprints];
    const partner = await workItemRequest<{ id: string; workItemKey: string }>(
      request,
      'work-items',
      'POST',
      {
        categoryId: f.full.id,
        projectId: f.project.id,
        teamId: f.adjacent.id,
        title: 'Partner checkout',
        piId: f.pi.id,
        sprintId: f.sprint.id,
      },
    );
    await context(page, f);
    await page.goto('/work-items/' + f.story.id);
    const section = page.locator(
      'section[aria-labelledby="dependencies-heading"]',
    );
    const addExternal = async (title: string, date: string) => {
      await page.getByRole('button', { name: '+ Add link' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add dependency' });
      await dialog.getByRole('radio', { name: 'External' }).click();
      await dialog.getByLabel('What').fill(title);
      await dialog.getByLabel('Who owns it').fill('Acquirer');
      await dialog.getByLabel('Expected by').fill(date);
      await dialog.getByRole('button', { name: 'Add dependency' }).click();
      await expect(dialog).toBeHidden();
    };
    // An in-PI date picks the landing Sprint; an out-of-PI date leaves it empty.
    await addExternal('Sandbox keys', f.day(15));
    await addExternal('Late contract', f.day(60));
    expect((await record('Sandbox keys')).landingSprintId).toBe(f.future.id);
    expect((await record('Late contract')).landingSprintId).toBeNull();

    // Date and landing Sprint change independently.
    const open = async (title: string) => {
      await section.getByRole('button', { name: title, exact: true }).click();
      return page.getByRole('dialog', { name: 'Edit external dependency' });
    };
    let edit = await open('Sandbox keys');
    await edit.getByLabel('Expected by').fill(f.day(22));
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(async () => (await record('Sandbox keys')).expectedDate)
      .toBe(f.day(22));
    expect((await record('Sandbox keys')).landingSprintId).toBe(f.future.id);
    await edit.getByLabel('Landing Sprint').selectOption(f.sprint.id);
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect
      .poll(async () => (await record('Sandbox keys')).landingSprintId)
      .toBe(f.sprint.id);
    expect((await record('Sandbox keys')).expectedDate).toBe(f.day(22));
    await edit.getByRole('button', { name: 'Close' }).click();

    // Planned SP and capacity ignore dependencies.
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.upcoming.id,
      toWorkItemId: f.story.id,
    });
    expect([await capacity(), (await board(f.team.id)).sprints]).toEqual(
      before,
    );

    // Two Teams share a record; each board shows it while it has an active link.
    const sandbox = await record('Sandbox keys');
    await workItemRequest(
      request,
      `external-dependencies/${sandbox.id}/links`,
      'POST',
      {
        workItemId: partner.id,
      },
    );
    expect(await titles(f.adjacent.id)).toContain('Sandbox keys');
    await section.getByRole('button', { name: 'Unlink Sandbox keys' }).click();
    await expect(
      section.getByText('Sandbox keys', { exact: true }),
    ).toBeHidden();
    expect(await titles(f.team.id)).not.toContain('Sandbox keys');
    expect(await titles(f.adjacent.id)).toContain('Sandbox keys');
    await workItemRequest(
      request,
      `work-items/${partner.id}/remove`,
      'POST',
      { reason: 'Not needed anymore' },
      200,
    );
    expect(await titles(f.adjacent.id)).not.toContain('Sandbox keys');
    await workItemRequest(
      request,
      `work-items/${partner.id}/restore`,
      'POST',
      {},
      200,
    );
    expect(await titles(f.adjacent.id)).toContain('Sandbox keys');

    // Delete refuses when the links changed since the list was shown.
    edit = await open('Late contract');
    await edit.getByRole('button', { name: 'Delete' }).click();
    const remove = page.getByRole('dialog', {
      name: 'Delete external dependency?',
    });
    const affected = remove.getByRole('list', { name: 'Affected work items' });
    await expect(affected).toContainText(f.story.workItemKey);
    await workItemRequest(
      request,
      `external-dependencies/${(await record('Late contract')).id}/links`,
      'POST',
      { workItemId: partner.id },
    );
    await remove.getByRole('button', { name: 'Delete' }).click();
    await expect(remove.getByRole('alert')).toBeVisible();
    await expect(affected).toContainText(partner.workItemKey);
    expect((await records()).map((r) => r.title)).toContain('Late contract');
    await remove.getByRole('button', { name: 'Delete' }).click();
    await expect(remove).toBeHidden();
    expect((await records()).map((r) => r.title)).not.toContain(
      'Late contract',
    );

    // After a move to another ART the kept record still opens (OD2).
    const moving = await workItemRequest<{ mutationVersion: number }>(
      request,
      'work-items/' + partner.id,
    );
    await workItemRequest(
      request,
      `work-items/${partner.id}/move-team`,
      'POST',
      {
        targetTrainId: destination.train.id,
        targetTeamId: destination.team.id,
        targetProjectId: destination.project.id,
        targetCategoryId: destination.full.id,
        expectedMutationVersion: moving.mutationVersion,
      },
      200,
    );
    await page.goto('/work-items/' + partner.id);
    edit = await open('Sandbox keys');
    await expect(edit.getByLabel('What')).toHaveValue('Sandbox keys');
    const landing = edit.getByLabel('Landing Sprint');
    await expect(landing).toHaveValue(f.sprint.id);
    await expect(landing.locator('option')).toHaveCount(2);
    await edit.getByRole('button', { name: 'Close' }).click();

    await workItemRequest(request, 'work-items/' + partner.id, 'PATCH', {
      featureId: destination.feature.id,
      piId: destination.pi.id,
    });
    await page.goto('/features/' + destination.feature.id);
    await page.getByRole('button', { name: /Sandbox keys for/ }).click();
    await expect(edit.getByLabel('What')).toHaveValue('Sandbox keys');
    await expect(landing).toHaveValue(f.sprint.id);
    await expect(landing.locator('option')).toHaveCount(2);
    await edit.getByRole('button', { name: 'Close' }).click();
  } finally {
    await dropExternals(request, f.train.id);
    await destination.cleanup(request);
    await f.cleanup(request);
  }
});

test('Drawing guards and off-board plan checks: hidden Removed cycle and later-PI predecessor', async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(200000);
  const f = await seedBacklog(request, 'Dependency guards');
  const read = () =>
    workItemRequest<TeamPiBoardView>(
      request,
      'pi-board?teamId=' + f.team.id + '&piId=' + f.pi.id,
    );
  const card = (key: string) => page.locator('[data-key="' + key + '"]');
  const post = (path: string, data: object) =>
    workItemRequest<{ id: string; workItemKey: string }>(
      request,
      path,
      'POST',
      data,
    );
  let later: { id: string } | undefined;
  let laterItem: { id: string; workItemKey: string } | undefined;
  try {
    // stretch → hidden → blocked, with the middle item Removed.
    const hidden = await post('work-items', {
      categoryId: f.full.id,
      projectId: f.project.id,
      teamId: f.team.id,
      title: 'Hidden middle step',
      piId: f.pi.id,
      sprintId: f.sprint.id,
    });
    await post('dependencies', {
      fromWorkItemId: f.stretch.id,
      toWorkItemId: hidden.id,
    });
    await post('dependencies', {
      fromWorkItemId: hidden.id,
      toWorkItemId: f.blocked.id,
    });
    await workItemRequest(
      request,
      `work-items/${hidden.id}/remove`,
      'POST',
      { reason: 'Not needed anymore' },
      200,
    );
    // Another Team delivers in the next PI: off this board, still checked.
    later = await post(`organization/pis/${f.nextPi.id}/iterations`, {
      name: 'Sprint next',
      kind: 'development',
      startDate: f.day(28),
      endDate: f.day(32),
    });
    laterItem = await post('work-items', {
      categoryId: f.full.id,
      projectId: f.project.id,
      teamId: f.adjacent.id,
      title: 'Partner settlement feed',
      piId: f.nextPi.id,
      sprintId: later.id,
    });
    await post('dependencies', {
      fromWorkItemId: laterItem.id,
      toWorkItemId: f.story.id,
    });
    // One late delivery shared by two cards gives two Cross-team rows.
    await post('external-dependencies', {
      trainId: f.train.id,
      piId: f.pi.id,
      boardTeamId: f.team.id,
      title: 'Shared late feed',
      provider: 'Clearing house',
      landingSprintId: f.future.id,
      workItemIds: [f.story.id, f.blocked.id],
    });
    const arrived = await workItemRequest<{
      externalDependency: { id: string; mutationVersion: number };
    }>(request, 'external-dependencies', 'POST', {
      trainId: f.train.id,
      piId: f.pi.id,
      boardTeamId: f.team.id,
      title: 'Signed acquirer contract',
      provider: 'Acquirer',
      landingSprintId: f.future.id,
      workItemIds: [f.story.id],
    });
    await workItemRequest(
      request,
      'external-dependencies/' + arrived.externalDependency.id,
      'PATCH',
      {
        status: 'arrived',
        expectedMutationVersion: arrived.externalDependency.mutationVersion,
      },
    );
    const lines = (await read()).dependencyLines.length;

    await context(page, f);
    await page.goto('/');
    await expect(card(f.story.workItemKey)).toBeVisible();
    await expect(page.getByText('Hidden middle step')).toHaveCount(0);

    await page.getByRole('button', { name: /Plan checks/ }).click();
    const checks = page.getByRole('dialog', { name: /Plan checks/ });
    await expect(checks).toContainText(laterItem.workItemKey);
    await expect(
      checks
        .locator('div')
        .filter({ hasText: /Shared late feed/ })
        .filter({
          has: page.getByRole('button', { name: /^Locate/ }),
        }),
    ).toHaveCount(2);
    await expect(checks).not.toContainText('Signed acquirer contract');
    await expect(
      checks
        .getByRole('button', { name: 'Locate ' + f.story.workItemKey })
        .first(),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    const from = card(f.blocked.workItemKey);
    await from.scrollIntoViewIfNeeded();
    await from.hover();
    const a = (await from
      .locator('..')
      .locator('[class*="anchor"]')
      .nth(7)
      .boundingBox())!;
    const to = (await card(f.stretch.workItemKey).boundingBox())!;
    await page.mouse.move(a.x + 3, a.y + 3);
    await page.mouse.down();
    await page.mouse.move(to.x + 100, to.y + 60, { steps: 10 });
    await page.mouse.up();
    const confirm = page.getByRole('dialog', { name: 'Add dependency?' });
    await expect(confirm.getByRole('alert')).toContainText('cycle');
    await expect(
      confirm.getByRole('button', { name: 'Add dependency' }),
    ).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    expect((await read()).dependencyLines.length).toBe(lines);

    // An Arrived tracker landing later raises no Cross-team warning (OD3).
    const tracker = page
      .locator('.react-flow__node')
      .filter({ hasText: 'Signed acquirer contract' });
    await tracker.scrollIntoViewIfNeeded();
    await tracker.hover();
    const t0 = (await tracker
      .locator('[class*="anchor"]')
      .nth(7)
      .boundingBox())!;
    const t1 = (await card(f.stretch.workItemKey).boundingBox())!;
    await page.mouse.move(t0.x + 3, t0.y + 3);
    await page.mouse.down();
    await page.mouse.move(t1.x + 100, t1.y + 60, { steps: 10 });
    await page.mouse.up();
    await expect(
      confirm.getByRole('button', { name: 'Add dependency' }),
    ).toBeEnabled();
    await expect(confirm).not.toContainText('Cross-team plan check');
    await confirm.getByRole('button', { name: 'Cancel' }).click();
  } finally {
    await dropExternals(request, f.train.id);
    if (laterItem)
      await workItemRequest(request, `work-items/${laterItem.id}`, 'DELETE');
    if (later)
      await workItemRequest(
        request,
        `organization/iterations/${later.id}`,
        'DELETE',
      );
    await f.cleanup(request);
  }
});

test('Feature page lists dependencies and opens the work item', async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(160000);
  const f = await seedBacklog(request, 'Dependency feature');
  try {
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.blocked.id,
      toWorkItemId: f.story.id,
    });
    await context(page, f);
    await page.goto('/features/' + f.feature.id);
    const row = page.getByRole('button', {
      name: new RegExp('for ' + f.story.workItemKey),
    });
    await expect(row).toBeVisible();
    await expect(row.getByRole('img', { name: /^Incoming/ })).toBeAttached();
    await row.click();
    await expect(
      page.getByRole('dialog', { name: 'Work item details' }),
    ).toBeVisible();
    await axe(page);
  } finally {
    await f.cleanup(request);
  }
});
