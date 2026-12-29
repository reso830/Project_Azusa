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
  linkedRisks: { id: string }[];
};

async function dropExternals(request: APIRequestContext, trainId: string) {
  const { externalDependencies } = await workItemRequest<{
    externalDependencies: External[];
  }>(request, 'external-dependencies?trainId=' + trainId);
  for (const e of externalDependencies)
    await workItemRequest(request, 'external-dependencies/' + e.id, 'DELETE', {
      expectedMutationVersion: e.mutationVersion,
      expectedLinkedWorkItemIds: e.linkedWorkItems.map((i) => i.id),
      expectedLinkedRiskIds: e.linkedRisks.map((r) => r.id),
      confirmed: true,
    });
}

const swapName = 'Swap predecessor and successor';
async function pickItem(
  dialog: Locator,
  side: 'predecessor' | 'successor',
  item: { workItemKey: string },
) {
  await dialog
    .getByRole('searchbox', { name: `Search ${side} by ID or title` })
    .fill(item.workItemKey);
  await dialog
    .getByRole('option', { name: new RegExp('^' + item.workItemKey + '\\b') })
    .click();
}
async function newNeed(
  dialog: Locator,
  title: string,
  provider: string,
  date?: string,
) {
  await dialog.getByRole('button', { name: 'New outside need' }).click();
  await dialog.getByLabel(/needed$/).fill(title);
  await dialog.getByLabel('Provider').fill(provider);
  if (date) await dialog.getByLabel(/^Expected/).fill(date);
}
async function boardMenu(page: Page, item: string) {
  await page.getByRole('button', { name: '+ New', exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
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

    // The item's own dialog starts with it as the locked Predecessor.
    await button('+ Add link').click();
    let dialog = page.getByRole('dialog', { name: 'Add dependency' });
    const add = () => dialog.getByRole('button', { name: 'Add dependency' });
    const sideOf = (name: string) =>
      dialog.getByRole('group', { name, exact: true });
    await expect(sideOf('Predecessor')).toContainText(f.upcoming.workItemKey);
    await expect(dialog.getByText('This item')).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: 'Clear predecessor' }),
    ).toHaveCount(0);
    await expect(add()).toBeDisabled();
    await expect(add()).toHaveAccessibleDescription('Choose a successor');
    // The reason is reachable from the keyboard, and Enter does nothing yet.
    await add().focus();
    await expect(add().locator('[popover]')).toBeVisible();
    await add().press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    // Planned after the story, so this way round clashes but is still allowed.
    await pickItem(dialog, 'successor', f.story);
    await expect(
      dialog.getByText('The predecessor finishes after the successor starts.'),
    ).toBeVisible();
    await expect(add()).toBeEnabled();
    await axe(page);
    await dialog.getByRole('button', { name: swapName }).click();
    await expect(sideOf('Successor')).toContainText(f.upcoming.workItemKey);
    await expect(dialog.getByText('This item')).toHaveCount(0);
    await expect(sideOf('Predecessor')).toContainText(f.story.workItemKey);
    await expect(
      dialog.getByText('The predecessor finishes after the successor starts.'),
    ).toBeHidden();
    // × turns a card back into a search and keeps focus there.
    await dialog.getByRole('button', { name: 'Clear predecessor' }).click();
    await expect(
      dialog.getByRole('searchbox', { name: /^Search predecessor/ }),
    ).toBeFocused();
    await pickItem(dialog, 'predecessor', f.story);
    await add().click();
    await expect(dialog).toBeHidden();
    await expect(
      section.getByRole('group', { name: 'Predecessor', exact: true }).first(),
    ).toBeVisible();
    await expect(button('+ Add link')).toBeFocused();

    // The name opens Edit; the Display name is optional and saved on Save only.
    const name = section.getByRole('button', {
      name: f.story.title,
      exact: true,
    });
    const edit = page.getByRole('dialog', { name: /^Edit dependency/ });
    await name.click();
    await edit.getByLabel(/^Display name/).fill('Card storage first');
    await expect(
      edit.getByRole('button', { name: 'Delete dependency' }),
    ).toBeDisabled();
    await axe(page);
    await edit.getByRole('button', { name: 'Cancel' }).click();
    await expect(edit).toBeHidden();
    await expect(name).not.toHaveAttribute('title', 'Card storage first');
    await name.click();
    await edit.getByLabel(/^Display name/).fill('Card storage first');
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    await expect(name).toHaveAttribute('title', 'Card storage first');

    // Linking the other way round would close a loop, so it is disabled.
    await button('+ Add link').click();
    dialog = page.getByRole('dialog', { name: 'Add dependency' });
    await dialog.getByRole('searchbox').fill(f.story.workItemKey);
    const looped = dialog.getByRole('option', {
      name: new RegExp(f.story.workItemKey),
    });
    await expect(looped).toBeDisabled();
    await expect(looped).toContainText('Would create a cycle');

    // External: the item takes the other side. Swap keeps the date and renames it.
    const itemRadio = dialog.getByRole('radio', { name: 'A work item' });
    const externalRadio = dialog.getByRole('radio', { name: 'External' });
    await itemRadio.focus();
    await expect(itemRadio).toHaveAttribute('tabindex', '0');
    await expect(externalRadio).not.toHaveAttribute('tabindex', '0');
    await page.keyboard.press('ArrowRight');
    await expect(externalRadio).toBeChecked();
    await expect(externalRadio).toBeFocused();
    await expect(externalRadio).toHaveAttribute('tabindex', '0');
    await expect(itemRadio).not.toHaveAttribute('tabindex', '0');
    await page.keyboard.press('ArrowLeft');
    await expect(itemRadio).toBeChecked();
    await expect(itemRadio).toBeFocused();
    await dialog.getByRole('radio', { name: 'External' }).click();
    await expect(sideOf('Successor')).toContainText(f.upcoming.workItemKey);
    await expect(dialog.getByText('This item')).toHaveCount(0);
    await newNeed(dialog, '3DS sandbox access', 'Acquirer', f.day(16));
    await dialog.getByRole('button', { name: swapName }).click();
    await expect(
      dialog.getByRole('radiogroup', { name: 'Successor is' }),
    ).toBeVisible();
    await expect(dialog.getByLabel(/^Expected on/)).toHaveValue(f.day(16));
    await expect(dialog.getByLabel(/needed$/)).toHaveValue(
      '3DS sandbox access',
    );
    await dialog.getByRole('button', { name: swapName }).click();
    await expect(dialog.getByLabel(/^Expected by/)).toHaveValue(f.day(16));
    await axe(page);
    await add().click();
    await expect(dialog).toBeHidden();
    const need = section.getByRole('button', {
      name: '3DS sandbox access',
      exact: true,
    });
    await expect(need).toBeVisible();
    await axe(page);

    // Reusing an opposite-direction need requires explicit confirmation.
    await page.goto('/work-items/' + f.story.id);
    await button('+ Add link').click();
    dialog = page.getByRole('dialog', { name: 'Add dependency' });
    await dialog.getByRole('radio', { name: 'External' }).click();
    // A WI key finds the need linked to it as well as the work item itself.
    await dialog
      .getByRole('searchbox', { name: 'Search outside needs' })
      .fill(f.upcoming.workItemKey);
    await expect(dialog.getByRole('option', { name: /^WI-/ })).toContainText(
      'Would create a cycle',
    );
    await dialog.getByRole('option', { name: /3DS sandbox access/ }).click();
    await expect(dialog.getByLabel(/^Expected by/)).toBeDisabled();
    await expect(dialog.getByLabel(/^Expected by/)).toHaveValue(f.day(16));
    // A need changed elsewhere since it was picked is not linked blind.
    const sandboxNeed = async () =>
      (
        await workItemRequest<{
          externalDependencies: (External & { title: string })[];
        }>(request, 'external-dependencies?trainId=' + f.train.id)
      ).externalDependencies.find((e) => e.title === '3DS sandbox access')!;
    const picked = await sandboxNeed();
    await workItemRequest(
      request,
      'external-dependencies/' + picked.id,
      'PATCH',
      {
        contact: 'desk@example.test',
        expectedMutationVersion: picked.mutationVersion,
      },
    );
    await dialog.getByRole('button', { name: 'Add dependency' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    const needSearch = dialog.getByRole('searchbox', {
      name: 'Search outside needs',
    });
    await expect(needSearch).toBeVisible();
    expect(
      (await sandboxNeed()).linkedWorkItems.map((i) => i.id),
    ).not.toContain(f.story.id);
    await needSearch.fill('');
    await needSearch.fill('sandbox');
    await dialog.getByRole('option', { name: /3DS sandbox access/ }).click();
    await dialog.getByRole('button', { name: swapName }).click();
    await expect(dialog.getByLabel(/^Expected on/)).toHaveValue('');
    await dialog
      .getByRole('searchbox', { name: 'Search outside needs' })
      .fill('sandbox');
    const opposite = dialog.getByRole('option', { name: /3DS sandbox access/ });
    await expect(opposite).toContainText('Reverses direction');
    await opposite.click();
    await expect(add()).toBeDisabled();
    const reverse = dialog.getByRole('checkbox', {
      name: /Reverse this dependency/,
    });
    await expect(reverse).toHaveAccessibleName(
      new RegExp(f.upcoming.workItemKey),
    );
    await reverse.check();
    await expect(add()).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();

    // Mark arrived is immediate, and waits while there are unsaved edits.
    await page.goto('/work-items/' + f.upcoming.id);
    await need.click();
    await edit.getByLabel('Provider').fill('Acquirer bank');
    await expect(
      edit.getByRole('button', { name: 'Mark arrived' }),
    ).toBeDisabled();
    await edit.getByLabel('Provider').fill('Acquirer');
    await edit.getByRole('button', { name: 'Mark arrived' }).click();
    await expect(
      edit.getByRole('button', { name: 'Reopen as upcoming' }),
    ).toBeVisible();
    await expect(edit.getByRole('heading')).toContainText('Arrived');
    const detail = await workItemRequest<{ isBlocked: boolean }>(
      request,
      'work-items/' + f.upcoming.id,
    );
    expect(detail.isBlocked).toBe(false);
    await edit.getByRole('button', { name: 'Delete dependency' }).click();
    const remove = page.getByRole('dialog', {
      name: 'Delete this dependency?',
    });
    await expect(remove).toContainText(
      `“3DS sandbox access” will be deleted, and ${f.upcoming.workItemKey} will no longer depend on it.`,
    );
    await axe(page);
    await remove.getByRole('button', { name: 'Delete dependency' }).click();
    await expect(remove).toBeHidden();
    await expect(need).toBeHidden();

    // Search reaches other ARTs for work items, but not to link an outside need.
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
    await dialog.getByRole('button', { name: swapName }).click();
    const candidates = '**/api/dependencies/candidates?**';
    await page.route(candidates, (route) =>
      route.fulfill({ status: 500, json: {} }),
    );
    await dialog.getByRole('searchbox').fill('Remote ledger');
    await expect(
      dialog.getByRole('alert').filter({ hasText: 'Search failed' }),
    ).toBeVisible();
    await expect(dialog.getByText('No matches.')).toHaveCount(0);
    await page.unroute(candidates);
    await dialog.getByRole('button', { name: 'Try again' }).click();
    const found = dialog.getByRole('option', {
      name: new RegExp(remote.workItemKey),
    });
    await expect(found).toContainText('Remote');
    await page.keyboard.press('Escape');
    await expect(found).toBeHidden();
    await externalRadio.click();
    await dialog
      .getByRole('searchbox', { name: 'Search outside needs' })
      .fill(remote.workItemKey);
    await expect(found).toContainText('Work item');
    await found.click();
    await expect(itemRadio).toBeChecked();
    await expect(sideOf('Predecessor')).toContainText(remote.workItemKey);
    await expect(sideOf('Successor')).toContainText(f.upcoming.workItemKey);
    await add().click();
    await expect(dialog).toBeHidden();
    await expect(section.getByText(remote.workItemKey)).toBeVisible();

    // The ID opens the work item instead.
    await section
      .getByRole('link', { name: remote.workItemKey, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp('/work-items/' + remote.id));
    await page.goto('/work-items/' + f.upcoming.id);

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
    const rows = section.getByRole('group', {
      name: 'Predecessor',
      exact: true,
    });
    for (const [title, key] of [
      [f.story.title, f.story.workItemKey],
      ['Remote ledger export', remote.workItemKey],
    ] as const) {
      await section.getByRole('button', { name: title, exact: true }).click();
      await edit.getByRole('button', { name: 'Delete dependency' }).click();
      await expect(remove).toContainText(
        `${f.upcoming.workItemKey} will no longer depend on ${key}. Both work items stay.`,
      );
      await remove.getByRole('button', { name: 'Delete dependency' }).click();
      await expect(remove).toBeHidden();
      // Exact, because WI-1 is also the start of WI-12.
      await expect(
        rows.filter({
          has: page.getByRole('link', { name: key, exact: true }),
        }),
      ).toHaveCount(0);
    }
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
    await expect(button('Edit Card network certification')).toBeVisible();
    await expect(
      page.getByRole('separator', { name: 'Resize External dependencies' }),
    ).toBeVisible();
    await expect(lines('late').first()).toBeAttached();
    await axe(page);

    // Keyboard: menus open with Enter, close with Escape, focus returns.
    for (const [name, popup] of [
      ['Lines All', page.getByRole('listbox', { name: 'Dependency lines' })],
      ['+ New', page.getByRole('menu', { name: 'New' })],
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
      .getByRole('button', {
        name: 'Locate ' + f.story.workItemKey,
        exact: true,
      })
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
    const trackerModal = page.getByRole('dialog', { name: /^Edit dependency/ });
    await expect(trackerModal.getByLabel(/needed$/)).toHaveValue(
      'Card network certification',
    );
    await page.keyboard.press('Escape');
    await expect(trackerModal).toBeHidden();
    await expect(editTracker).toBeFocused();

    // + New → Dependency starts empty and enables Add once both sides are chosen.
    await boardMenu(page, 'Dependency');
    const add = page.getByRole('dialog', { name: 'Add dependency' });
    await expect(add.getByRole('searchbox')).toHaveCount(2);
    const predecessor = add.getByRole('searchbox', {
      name: /^Search predecessor/,
    });
    const swap = add.getByRole('button', { name: swapName });
    const resting = await add.boundingBox();
    const divider = await swap.boundingBox();
    await predecessor.dblclick();
    await expect(add.getByRole('option').first()).toBeVisible();
    await predecessor.fill('a');
    await expect(add.getByRole('option').first()).toBeVisible();
    expect(await add.boundingBox()).toEqual(resting);
    expect(await swap.boundingBox()).toEqual(divider);
    await predecessor.press('Escape');
    await add.getByRole('radio', { name: 'External' }).click();
    const outsideSearch = add.getByRole('searchbox', {
      name: 'Search outside needs',
    });
    await outsideSearch.dblclick();
    await expect(add.getByRole('option').first()).toBeVisible();
    await outsideSearch.press('Escape');
    await expect(
      add.getByRole('button', { name: 'Add dependency' }),
    ).toHaveAccessibleDescription(
      'Pick or add an outside need, and choose a successor',
    );
    await newNeed(add, 'Merchant certificates', 'Bank partner');
    await pickItem(add, 'successor', f.blocked);
    await add.getByRole('button', { name: 'Add dependency' }).click();
    await expect(add).toBeHidden();
    await expect(button('Edit Merchant certificates')).toBeVisible();
    // Undated: it lands in its work item's Sprint.
    expect(
      (await read()).externalTrackers.find(
        (t) => t.title === 'Merchant certificates',
      )?.landingSprintId,
    ).toBe(f.sprint.id);

    // Buffers never offer the External dependencies lane.
    await boardMenu(page, 'Buffer');
    await expect(
      page
        .getByLabel('Project')
        .locator('option', { hasText: 'External dependencies' }),
    ).toHaveCount(0);
    await page.keyboard.press('Escape');

    // Dragging from the tracker title also works, without opening the editor.
    const tracker = page
      .locator('[data-tracker]')
      .filter({ hasText: 'Merchant certificates' });
    await tracker.scrollIntoViewIfNeeded();
    const box = (await tracker.boundingBox())!;
    const moved = page.waitForRequest((r) => r.url().includes('/move-sprint'));
    await page.mouse.move(box.x + 60, box.y + 44);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 44, { steps: 8 });
    await page.mouse.move(box.x + 600, box.y + 44, { steps: 8 });
    await page.mouse.up();
    await moved;
    await expect(trackerModal).toBeHidden();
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

    // A mirror is only ever a predecessor. An outside party can be either end.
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
    await drawFrom(node('Partner token vault'), stretchNode);
    await expect(
      confirm.getByRole('button', { name: swapName }),
    ).toBeDisabled();
    await expect(
      confirm.getByRole('button', { name: swapName }),
    ).toHaveAttribute('title', /\S/);
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await drawFrom(stretchNode, node('Partner token vault'));
    await expect(confirm).toHaveCount(0);
    await drawFrom(node('Card network certification'), stretchNode);
    await expect(confirm.getByRole('button', { name: swapName })).toBeEnabled();
    await expect(confirm).not.toContainText('reverses it');
    await confirm.getByRole('button', { name: swapName }).click();
    await expect(confirm).toContainText(
      `Adding this also reverses it for ${f.story.workItemKey}.`,
    );
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toBeHidden();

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

    // Cross-Team mirror: local layout only. Clicking still opens the source.
    const mirror = page.locator('[data-key="' + remote.workItemKey + '"]');
    await expect(mirror).toContainText(/Planned on .*Adjacent's board/);
    const readMirror = async () =>
      (await read()).crossTeamMirrors.find((m) => m.id === remote.id)!;
    const before = await readMirror();
    const label = mirror.getByRole('button');
    await expect(label).toHaveCSS('cursor', 'grab');
    await label.scrollIntoViewIfNeeded();
    const bounds = (await label.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (before.placement.xPx < 150 ? 24 : -24), y, {
      steps: 6,
    });
    await page.mouse.up();
    await expect
      .poll(async () => (await readMirror()).placement.xPx)
      .not.toBe(before.placement.xPx);
    expect((await readMirror()).sourceSprintId).toBe(f.sprint.id);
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
    await button('+ New').click();
    await expect(
      page.getByRole('menuitem', { name: 'Dependency', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('menuitem', { name: 'Dependency', exact: true }),
    ).toHaveAttribute('title', /\S/);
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
      await newNeed(dialog, title, 'Acquirer', date);
      await dialog.getByRole('button', { name: 'Add dependency' }).click();
      await expect(dialog).toBeHidden();
    };
    // An in-PI date picks the landing Sprint; an out-of-PI date leaves it empty.
    await addExternal('Sandbox keys', f.day(15));
    await addExternal('Late contract', f.day(60));
    expect((await record('Sandbox keys')).landingSprintId).toBe(f.future.id);
    expect((await record('Late contract')).landingSprintId).toBeNull();

    // A new date moves the landing Sprint; other edits leave a hand-placed one alone.
    const open = async (title: string) => {
      await section.getByRole('button', { name: title, exact: true }).click();
      return page.getByRole('dialog', { name: /^Edit dependency/ });
    };
    const save = async (dialog: Locator) => {
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(dialog).toBeHidden();
    };
    let edit = await open('Sandbox keys');
    await edit.getByLabel(/^Expected by/).fill(f.day(22));
    await save(edit);
    let sandbox = await record('Sandbox keys');
    expect(sandbox.expectedDate).toBe(f.day(22));
    expect(sandbox.landingSprintId).toBe(f.empty.id);
    await workItemRequest(
      request,
      `external-dependencies/${sandbox.id}/move-sprint`,
      'POST',
      {
        teamId: f.team.id,
        piId: f.pi.id,
        targetIterationId: f.sprint.id,
        xPx: 0,
        yPx: 0,
        expectedMutationVersion: sandbox.mutationVersion,
      },
      200,
    );
    edit = await open('Sandbox keys');
    await edit.getByLabel(/^Contact/).fill('ops@example.test');
    await save(edit);
    sandbox = await record('Sandbox keys');
    expect(sandbox.landingSprintId).toBe(f.sprint.id);
    expect(sandbox.expectedDate).toBe(f.day(22));
    edit = await open('Sandbox keys');
    await edit.getByLabel(/^Expected by/).fill(f.day(15));
    await save(edit);
    expect((await record('Sandbox keys')).landingSprintId).toBe(f.future.id);

    // Clearing the date drops a hand-placed Sprint back to the linked item's.
    await workItemRequest(
      request,
      `external-dependencies/${sandbox.id}/move-sprint`,
      'POST',
      {
        teamId: f.team.id,
        piId: f.pi.id,
        targetIterationId: f.empty.id,
        xPx: 0,
        yPx: 0,
        expectedMutationVersion: (await record('Sandbox keys')).mutationVersion,
      },
      200,
    );
    expect((await record('Sandbox keys')).landingSprintId).toBe(f.empty.id);
    edit = await open('Sandbox keys');
    await edit.getByLabel(/^Expected by/).fill('');
    await save(edit);
    expect(await record('Sandbox keys')).toMatchObject({
      expectedDate: null,
      landingSprintId: f.sprint.id,
      landingSprintManual: false,
    });

    // Planned SP and capacity ignore dependencies.
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.upcoming.id,
      toWorkItemId: f.story.id,
    });
    expect([await capacity(), (await board(f.team.id)).sprints]).toEqual(
      before,
    );

    // Two Teams share a record; each board shows it while it has an active link.
    await workItemRequest(
      request,
      `external-dependencies/${sandbox.id}/links`,
      'POST',
      {
        workItemId: partner.id,
      },
    );
    expect(await titles(f.adjacent.id)).toContain('Sandbox keys');
    edit = await open('Sandbox keys');
    await edit
      .getByRole('button', {
        name: 'Unlink ' + f.story.workItemKey,
        exact: true,
      })
      .click();
    expect(await titles(f.team.id)).toContain('Sandbox keys');
    await save(edit);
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
    await edit.getByRole('button', { name: 'Delete dependency' }).click();
    const remove = page.getByRole('dialog', {
      name: 'Delete this dependency?',
    });
    await expect(remove).toContainText(f.story.workItemKey);
    await workItemRequest(
      request,
      `external-dependencies/${(await record('Late contract')).id}/links`,
      'POST',
      { workItemId: partner.id },
    );
    await remove.getByRole('button', { name: 'Delete dependency' }).click();
    await expect(remove.getByRole('alert')).toBeVisible();
    await expect(remove).toContainText(partner.workItemKey);
    expect((await records()).map((r) => r.title)).toContain('Late contract');
    await remove.getByRole('button', { name: 'Delete dependency' }).click();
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
    await expect(edit.getByLabel(/needed$/)).toHaveValue('Sandbox keys');
    await expect(edit).toContainText(partner.workItemKey);
    await edit.getByRole('button', { name: 'Cancel' }).click();

    await workItemRequest(request, 'work-items/' + partner.id, 'PATCH', {
      featureId: destination.feature.id,
      piId: destination.pi.id,
    });
    await page.goto('/features/' + destination.feature.id);
    await page
      .getByRole('button', { name: 'Sandbox keys', exact: true })
      .click();
    await expect(edit.getByLabel(/needed$/)).toHaveValue('Sandbox keys');
    await edit.getByRole('button', { name: 'Cancel' }).click();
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
        .getByRole('button', {
          name: 'Locate ' + f.story.workItemKey,
          exact: true,
        })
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

test('Feature page: the name edits the dependency and the ID opens the work item', async ({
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
    const section = page.locator(
      'section[aria-labelledby="feature-dependencies"]',
    );
    await expect(
      section.getByRole('img', { name: /^Incoming/ }),
    ).toBeAttached();
    await section
      .getByRole('button', { name: f.blocked.title, exact: true })
      .click();
    const edit = page.getByRole('dialog', { name: /^Edit dependency/ });
    await axe(page);

    // Swap applies only on Save.
    const sideOf = (name: string) =>
      edit.getByRole('group', { name, exact: true });
    await edit.getByRole('button', { name: swapName }).click();
    await expect(sideOf('Predecessor')).toContainText(f.story.workItemKey);
    await edit.getByRole('button', { name: 'Cancel' }).click();
    const link = () =>
      workItemRequest<{
        dependencies: {
          predecessors: { workItem: { id: string } }[];
          successors: { dependencyId: string; workItem: { id: string } }[];
        };
      }>(request, 'work-items/' + f.story.id);
    expect((await link()).dependencies.predecessors).toHaveLength(1);
    await section
      .getByRole('button', { name: f.blocked.title, exact: true })
      .click();
    await edit.getByRole('button', { name: swapName }).click();
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    expect((await link()).dependencies.successors[0]!.workItem.id).toBe(
      f.blocked.id,
    );
    // Then point the same dependency at another work item.
    await section
      .getByRole('button', { name: f.story.title, exact: true })
      .click();
    await edit.getByRole('button', { name: 'Clear successor' }).click();
    await expect(edit.getByRole('button', { name: 'Save' })).toBeDisabled();
    await pickItem(edit, 'successor', f.upcoming);
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    expect((await link()).dependencies.successors[0]!.workItem.id).toBe(
      f.upcoming.id,
    );

    // Both ends move in another session while Edit is open: it follows them.
    await section
      .getByRole('button', { name: f.story.title, exact: true })
      .click();
    await edit.getByLabel(/^Display name/).fill('Stale name');
    const moved = (await link()).dependencies.successors[0]!;
    await workItemRequest(
      request,
      'dependencies/' + moved.dependencyId,
      'PATCH',
      {
        expectedFromWorkItemId: f.story.id,
        expectedToWorkItemId: f.upcoming.id,
        fromWorkItemId: f.blocked.id,
        toWorkItemId: f.stretch.id,
      },
    );
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit.getByRole('alert')).toBeVisible();
    await expect(sideOf('Predecessor')).toContainText(f.blocked.workItemKey);
    await expect(sideOf('Successor')).toContainText(f.stretch.workItemKey);
    // The page behind follows too, so its row opens the moved dependency.
    await edit.getByRole('button', { name: 'Cancel' }).click();
    await section
      .getByRole('button', { name: f.blocked.title, exact: true })
      .click();
    await expect(sideOf('Successor')).toContainText(f.stretch.workItemKey);
    await edit.getByRole('button', { name: swapName }).click();
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    await workItemRequest(
      request,
      'dependencies/' + moved.dependencyId,
      'PATCH',
      {
        expectedFromWorkItemId: f.stretch.id,
        expectedToWorkItemId: f.blocked.id,
        fromWorkItemId: f.story.id,
        toWorkItemId: f.upcoming.id,
      },
    );
    await page.reload();

    await section
      .getByRole('button', { name: f.upcoming.workItemKey, exact: true })
      .click();
    await expect(
      page.getByRole('dialog', { name: 'Work item details' }),
    ).toBeVisible();
    await axe(page);

    // External rows say which way round; a Display name shows on hover.
    for (const [title, direction] of [
      ['Outgoing feed', 'successor'],
      ['Incoming feed', 'predecessor'],
    ] as const)
      await workItemRequest(request, 'external-dependencies', 'POST', {
        trainId: f.train.id,
        piId: f.pi.id,
        title,
        provider: 'Acquirer',
        direction,
        workItemIds: [f.story.id],
      });
    const [kept] = (
      await workItemRequest<{
        dependencies: { successors: { dependencyId: string }[] };
      }>(request, 'work-items/' + f.story.id)
    ).dependencies.successors;
    await workItemRequest(
      request,
      'dependencies/' + kept!.dependencyId,
      'PATCH',
      {
        expectedFromWorkItemId: f.story.id,
        expectedToWorkItemId: f.upcoming.id,
        name: 'Checkout before confirmation',
      },
    );
    await page.goto('/features/' + f.feature.id);
    const row = (title: string) =>
      section.locator('div').filter({
        has: page.getByRole('button', { name: title, exact: true }),
      });
    await expect(row('Outgoing feed')).toContainText(
      new RegExp('waits on\\s*' + f.story.workItemKey),
    );
    await expect(row('Incoming feed')).toContainText(
      new RegExp('for\\s*' + f.story.workItemKey),
    );
    await expect(
      section.getByRole('button', { name: f.story.title, exact: true }),
    ).toHaveAttribute('title', /Checkout before confirmation/);
  } finally {
    await dropExternals(request, f.train.id);
    await f.cleanup(request);
  }
});

test('External successors on the board: placement, late checks, clickable lines and reversing a need', async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(200000);
  const f = await seedBacklog(request, 'Dependency outgoing');
  const read = () =>
    workItemRequest<TeamPiBoardView>(
      request,
      'pi-board?teamId=' + f.team.id + '&piId=' + f.pi.id,
    );
  const tracker = async (title: string) =>
    (await read()).externalTrackers.find((t) => t.title === title)!;
  const node = (text: string) =>
    page.locator('.react-flow__node').filter({ hasText: text });
  const line = (name: string) =>
    page.getByRole('button', { name: 'Edit dependency ' + name, exact: true });
  const edit = page.getByRole('dialog', { name: /^Edit dependency/ });
  // Click where the line is not covered by a card.
  async function clickLine(name: string, drag = 0) {
    await line(name).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const point = await line(name).evaluate((el) => {
      const path = el as unknown as SVGPathElement;
      const matrix = path.getScreenCTM()!;
      for (let i = 1; i < 40; i++) {
        const p = path
          .getPointAtLength((path.getTotalLength() * i) / 40)
          .matrixTransform(matrix);
        if (document.elementFromPoint(p.x, p.y + 4) === path)
          return { x: p.x, y: p.y + 4 };
      }
      return null;
    });
    expect(point, 'a reachable point near ' + name).not.toBeNull();
    await page.mouse.move(point!.x, point!.y);
    await page.mouse.down();
    if (drag) await page.mouse.move(point!.x + drag, point!.y, { steps: 3 });
    await page.mouse.up();
  }
  async function draw(source: Locator, target: Locator) {
    await expect(
      page.locator('[data-pi-board-viewport] [aria-busy="true"]'),
    ).toHaveCount(0);
    await source.scrollIntoViewIfNeeded();
    await source.hover();
    const a = (await source.locator('[class*="anchor"]').nth(7).boundingBox())!;
    const b = (await target.boundingBox())!;
    await page.mouse.move(a.x + 3, a.y + 3);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
    await page.mouse.up();
  }
  try {
    await context(page, f);
    await page.goto('/');
    await expect(node(f.story.title)).toBeVisible();

    // Undated and outgoing: it lands with the latest work item and is never late.
    await boardMenu(page, 'Dependency');
    const add = page.getByRole('dialog', { name: 'Add dependency' });
    await add.getByRole('radio', { name: 'External' }).click();
    await add.getByRole('button', { name: swapName }).click();
    await pickItem(add, 'predecessor', f.story);
    await newNeed(add, 'Wallet certification', 'Card scheme');
    await add.getByRole('button', { name: 'Add dependency' }).click();
    await expect(add).toBeHidden();
    await expect(node('Wallet certification')).toContainText('Waits on');
    expect((await tracker('Wallet certification')).landingSprintId).toBe(
      f.sprint.id,
    );
    const confirm = page.getByRole('dialog', { name: 'Add dependency?' });
    await draw(node(f.upcoming.title), node('Wallet certification'));
    await expect(confirm).not.toContainText('reverses it');
    await expect(confirm).not.toContainText('plan check will flag it');
    await confirm.getByRole('button', { name: 'Add dependency' }).click();
    await expect(confirm).toBeHidden();
    await expect
      .poll(async () => (await tracker('Wallet certification')).landingSprintId)
      .toBe(f.future.id);
    const outgoing = (await read()).dependencyLines;
    expect(outgoing).toHaveLength(2);
    for (const l of outgoing) {
      expect(l.toNodeType).toBe('external_dependency');
      expect(l.style).not.toBe('late');
    }
    await axe(page);

    // A line opens Edit by click or keyboard; moving 4px or more is not a click.
    const name = f.story.workItemKey + ' → Wallet certification';
    await clickLine(name, 8);
    await expect(edit).toHaveCount(0);
    await clickLine(name);
    await expect(edit).toBeVisible();
    await expect(edit.getByRole('button', { name: /arrived/i })).toHaveCount(0);

    // An early date makes both work items late, on the board and in Plan checks.
    await edit.getByLabel(/^Expected on/).fill(f.day(-7));
    await expect(edit.getByRole('heading')).toContainText('Late');
    await expect(
      edit.getByText('The predecessor finishes after the successor starts.'),
    ).toBeVisible();
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    await expect(page.locator('g[data-line="late"]')).toHaveCount(2);
    await page.getByRole('button', { name: /Plan checks/ }).click();
    const checks = page.getByRole('dialog', { name: /Plan checks/ });
    await expect(checks).toContainText('Wallet certification');
    await expect(
      checks.getByText('Cross-team', { exact: true }).first(),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    // Swap in Edit reverses the whole record, for every linked work item.
    await line(name).focus();
    await page.keyboard.press('Enter');
    await edit.getByRole('button', { name: swapName }).click();
    await expect(edit).toContainText(
      `Saving reverses this dependency for ${f.story.workItemKey} and ${f.upcoming.workItemKey}.`,
    );
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    await expect(
      line('Wallet certification → ' + f.story.workItemKey),
    ).toBeAttached();
    expect((await tracker('Wallet certification')).direction).toBe(
      'predecessor',
    );

    // Reversing an Arrived need reopens it, and it stays Upcoming on the way back.
    const wallet = async () =>
      (
        await workItemRequest<{
          externalDependencies: (Omit<External, 'linkedWorkItems'> & {
            title: string;
            direction: string;
            status: string;
            linkedWorkItems: { id: string; workItemKey: string }[];
          })[];
        }>(request, 'external-dependencies?trainId=' + f.train.id)
      ).externalDependencies.find((e) => e.title === 'Wallet certification')!;
    const openWallet = () =>
      node('Wallet certification').locator('header').click();
    const arrive = edit.getByRole('button', { name: 'Mark arrived' });
    const reopen = edit.getByRole('button', { name: 'Reopen as upcoming' });
    await openWallet();
    await arrive.click();
    await expect(reopen).toBeVisible();
    await edit.getByRole('button', { name: swapName }).click();
    await expect(edit).toContainText('It goes back to Upcoming.');
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    expect(await wallet()).toMatchObject({
      direction: 'successor',
      status: 'upcoming',
    });
    await expect(line(name)).toBeAttached();
    await openWallet();
    await expect(edit.getByLabel(/^Expected on/)).toBeVisible();
    await expect(arrive).toHaveCount(0);
    await expect(reopen).toHaveCount(0);
    await edit.getByRole('button', { name: swapName }).click();
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();
    expect(await wallet()).toMatchObject({
      direction: 'predecessor',
      status: 'upcoming',
    });
    await openWallet();
    await expect(arrive).toBeVisible();
    await edit.getByRole('button', { name: 'Cancel' }).click();
    await expect(
      line('Wallet certification → ' + f.story.workItemKey),
    ).toBeAttached();

    // Drawing the opposite way names who else it reverses, then does it at once.
    await draw(node(f.stretch.title), node('Wallet certification'));
    await expect(confirm).toContainText(
      `Adding this also reverses it for ${f.story.workItemKey} and ${f.upcoming.workItemKey}.`,
    );
    await axe(page);
    // Another session links a card meanwhile: stay open, re-read, confirm again.
    const stale = await wallet();
    await workItemRequest(
      request,
      `external-dependencies/${stale.id}/links`,
      'POST',
      { workItemId: f.blocked.id },
    );
    await confirm.getByRole('button', { name: 'Add dependency' }).click();
    await expect(confirm.getByRole('alert')).toBeVisible();
    const current = await wallet();
    expect(current.direction).toBe('predecessor');
    expect(current.linkedWorkItems.map((i) => i.id)).not.toContain(
      f.stretch.id,
    );
    const keys = new Intl.ListFormat('en', { type: 'conjunction' }).format(
      current.linkedWorkItems.map((i) => i.workItemKey),
    );
    await expect(confirm).toContainText(
      `Adding this also reverses it for ${keys}.`,
    );
    await confirm.getByRole('button', { name: 'Add dependency' }).click();
    await expect(confirm).toBeHidden();
    await expect
      .poll(async () => {
        const t = await tracker('Wallet certification');
        return [t.direction, t.consumingWorkItems.length];
      })
      .toEqual(['successor', 4]);
    expect((await wallet()).linkedWorkItems.map((i) => i.id)).toContain(
      f.stretch.id,
    );
    await workItemRequest(
      request,
      `external-dependencies/${stale.id}/links/${f.blocked.id}`,
      'DELETE',
    );

    // Clicking the tracker opens the same dialog.
    await node('Wallet certification').locator('header').click();
    await expect(edit.getByLabel(/needed$/)).toHaveValue(
      'Wallet certification',
    );
    await edit.getByRole('button', { name: 'Cancel' }).click();

    // A line between two work items opens the same dialog.
    await workItemRequest(request, 'dependencies', 'POST', {
      fromWorkItemId: f.stretch.id,
      toWorkItemId: f.upcoming.id,
    });
    await page.reload();
    await clickLine(f.stretch.workItemKey + ' → ' + f.upcoming.workItemKey);
    await expect(edit.getByLabel(/^Display name/)).toBeVisible();
    await edit.getByRole('button', { name: 'Cancel' }).click();
  } finally {
    await dropExternals(request, f.train.id);
    await f.cleanup(request);
  }
});
