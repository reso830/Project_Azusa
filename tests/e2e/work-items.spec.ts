import AxeBuilder from '@axe-core/playwright';
import {
  expect as baseExpect,
  test,
  type Locator,
  type Page,
} from '@playwright/test';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import {
  chooseOption,
  seedWorkItems,
  startCreation,
  workItemAction,
  workItemRequest,
  type WorkItemsBrowserFixture,
} from '../support/work-items-browser-fixture';

let fixture: WorkItemsBrowserFixture;
// The first mutation on each route may include a cold Next.js compilation.
const expect = baseExpect.configure({ timeout: 15_000 });
test.describe.configure({ timeout: 150_000 });
test.use({ actionTimeout: 12_000 });
test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000);
  fixture = await seedWorkItems(request, 'Journeys');
});
test.afterAll(async ({ request }) => {
  test.setTimeout(120_000);
  await fixture?.cleanup(request);
});

function itemRoute(item: Pick<WorkItemDetail, 'id'>) {
  return `/work-items/${item.id}`;
}
function detailsModal(page: Page) {
  return page.getByRole('dialog', { name: 'Work item details' });
}
async function openItem(page: Page, item: WorkItemDetail) {
  await page
    .getByRole('button', { name: new RegExp(item.workItemKey + ':') })
    .click();
  const modal = detailsModal(page);
  await expect(
    modal.getByRole('heading', { name: item.title, exact: true }),
  ).toBeVisible();
  return modal;
}
async function createFromDraft(draft: Locator, title: string, team = true) {
  if (team) await chooseOption(draft, 'Team', fixture.prefix + ' Team');
  await draft.getByRole('textbox', { name: 'Title', exact: true }).fill(title);
}
async function chooseRegistryArt(page: Page) {
  const art = page.getByLabel(/^ART: .*Switch ART$/);
  await expect(art).toBeVisible();
  if (
    !(await art.getAttribute('aria-label'))?.includes(fixture.prefix + ' ART')
  ) {
    await art.click();
    await page
      .getByRole('button', { name: fixture.prefix + ' ART', exact: true })
      .click();
  }
}

test('creates Full Story from Projects and standalone Light Story and Bug from lookup', async ({
  page,
}) => {
  await page.goto('/projects');
  await chooseRegistryArt(page);
  await page
    .getByRole('button', { name: new RegExp(fixture.project.name) })
    .first()
    .click();
  const link = page.getByRole('link', { name: 'View work items' });
  await expect(link).toHaveAttribute(
    'href',
    `/work-items?projectId=${fixture.project.id}`,
  );
  await page.getByLabel('New', { exact: true }).click();
  await page
    .getByRole('button', { name: 'New work item', exact: true })
    .click();
  let draft = await startCreation(page, fixture, 'Feature development');
  await expect(
    draft.getByRole('button', { name: 'Project: ' + fixture.project.name }),
  ).toBeVisible();
  await createFromDraft(draft, fixture.prefix + ' Full Story');
  await chooseOption(draft, 'Feature', new RegExp(fixture.feature.featureKey));
  await draft
    .getByRole('textbox', { name: 'As a', exact: true })
    .fill('a returning customer');
  await draft
    .getByRole('textbox', { name: 'I want to', exact: true })
    .fill('remember the last card');
  await draft
    .getByRole('textbox', { name: 'So that', exact: true })
    .fill('I can check out');
  await draft.getByRole('button', { name: 'Create', exact: true }).click();
  let opened = detailsModal(page);
  await expect(
    opened.getByRole('heading', {
      name: fixture.prefix + ' Full Story',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    opened.getByRole('button', { name: 'Sprint: No sprint' }),
  ).toHaveCount(2);
  await expect(
    opened.getByText('remember the last card', { exact: true }),
  ).toBeVisible();
  await opened
    .getByRole('button', { name: 'Close work item', exact: true })
    .click();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`projectId=${fixture.project.id}`));
  await expect(
    page.getByRole('button', { name: 'Project: ' + fixture.project.name }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('button', { name: 'Work item', exact: true }).click();
  draft = await startCreation(page, fixture, 'Enabler');
  await createFromDraft(draft, fixture.prefix + ' Standalone');
  await chooseOption(draft, 'Project', fixture.project.name);
  await draft
    .getByRole('textbox', { name: 'Description', exact: true })
    .fill('Standalone work.');
  await draft
    .getByRole('button', { name: 'Create and add another', exact: true })
    .click();
  await expect(
    draft.getByRole('textbox', { name: 'Title', exact: true }),
  ).toHaveValue('');
  await draft.getByRole('button', { name: /Change type/ }).click();
  draft = await startCreation(page, fixture, 'SW maintenance');
  await createFromDraft(draft, fixture.prefix + ' Bug reported');
  await chooseOption(draft, 'Severity', /S2 · Major/);
  await chooseOption(draft, 'Environment', 'Production');
  await draft
    .getByRole('textbox', { name: 'Expected result', exact: true })
    .fill('Stable list');
  await draft
    .getByRole('textbox', { name: 'Actual result', exact: true })
    .fill('List flashes');
  await draft.getByRole('button', { name: 'Add step', exact: true }).click();
  await draft.getByRole('textbox', { name: 'New step' }).fill('Open the list');
  await draft.getByRole('button', { name: 'Add step', exact: true }).click();
  await draft.getByRole('button', { name: 'Create', exact: true }).click();
  opened = detailsModal(page);
  await expect(
    opened.getByRole('heading', {
      name: fixture.prefix + ' Bug reported',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    opened.getByRole('button', { name: 'Severity: S2 · Major' }),
  ).toBeVisible();
  await expect(opened.getByText(/^WI-\d+$/)).toBeVisible();
  await expect(
    opened.getByRole('button', { name: 'Bug', exact: true }),
  ).toBeVisible();
  await expect(
    opened.getByText('Open the list', { exact: true }),
  ).toBeVisible();
  await expect(
    opened.getByRole('tab', { name: /Acceptance criteria/ }),
  ).toHaveCount(0);
  await opened
    .getByRole('button', { name: 'Close work item', exact: true })
    .click();
  await page.getByRole('searchbox', { name: 'Search' }).fill('Standalone');
  await page
    .getByRole('button', {
      name: new RegExp(fixture.prefix + ' Standalone'),
    })
    .click();
  opened = detailsModal(page);
  await expect(opened.getByText(/^WI-\d+$/)).toBeVisible();
  await expect(
    opened.getByRole('button', { name: 'Story', exact: true }),
  ).toBeVisible();
  await expect(
    opened.getByRole('button', { name: 'Acceptance criteria', exact: true }),
  ).toBeVisible();
  await chooseOption(opened, 'Sprint', /Sprint prefill/);
  await expect(
    opened.getByRole('button', { name: 'Sprint: Sprint prefill' }),
  ).toHaveCount(2);
  await expect(
    opened.getByRole('button', { name: 'PI: PI 2027.1' }),
  ).toBeVisible();
  await expect(
    opened.getByRole('button', { name: 'Owner: Unassigned' }),
  ).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await opened.getByRole('button', { name: 'Copy link' }).click();
  await expect(
    opened.getByRole('status').filter({ hasText: 'Link copied.' }),
  ).toBeVisible();
});

test('copies Team templates, cycles checklist statuses and manages universal Tags', async ({
  page,
  request,
}) => {
  await page.goto('/settings/team/work-item-templates');
  await page
    .getByRole('button', { name: /^Team: .*Switch Team/ })
    .last()
    .click();
  await page
    .getByRole('menuitemradio', { name: fixture.prefix + ' Team', exact: true })
    .click();
  await expect(page.getByText('Code reviewed', { exact: true })).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Add item to Definition of Done',
      exact: true,
    })
    .click();
  let dialog = page.getByRole('dialog');
  await dialog
    .getByRole('textbox', { name: 'Item label', exact: true })
    .fill('Accessibility verified');
  await dialog.getByRole('button', { name: 'Add item', exact: true }).click();
  await expect(
    page.getByText('Accessibility verified', { exact: true }),
  ).toBeVisible();
  const copied = await workItemRequest<WorkItemDetail>(
    request,
    'work-items',
    'POST',
    {
      projectId: fixture.project.id,
      teamId: fixture.team.id,
      categoryId: fixture.full.id,
      title: fixture.prefix + ' template copy',
    },
  );
  expect(copied.checklists.dod?.items.map(({ label }) => label)).toContain(
    'Accessibility verified',
  );
  const earlier = await workItemRequest<WorkItemDetail>(
    request,
    'work-items/' + fixture.story.id,
  );
  expect(earlier.checklists.dod?.items.map(({ label }) => label)).toEqual([
    'Code reviewed',
  ]);
  await page.goto(itemRoute(fixture.story));
  const criterion = page.getByRole('checkbox', {
    name: /The saved card is preselected/,
  });
  await criterion.click();
  await expect(criterion).toHaveAttribute('aria-checked', 'true');
  await criterion.click();
  await expect(criterion).toHaveAttribute('aria-checked', 'mixed');
  await expect(
    page.getByRole('tab', { name: /Acceptance criteria 0\/0/ }),
  ).toBeVisible();
  await criterion.click();
  await expect(criterion).toHaveAttribute('aria-checked', 'false');
  await page.goto('/settings/app/tags');
  await page.getByRole('button', { name: 'Tag', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'New tag' });
  await dialog
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill(fixture.tags.toUpperCase() + ' API Migration');
  await dialog.getByRole('button', { name: 'Create tag' }).click();
  const tag = fixture.tags + '-api-migration';
  await expect(
    page.getByRole('rowheader', { name: tag, exact: true }),
  ).toBeVisible();
  await page.goto(itemRoute(fixture.story));
  await page.getByRole('button', { name: 'Tag', exact: true }).click();
  await expect(page.getByLabel('Matching tags')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel tag' }).click();
  await page.getByRole('button', { name: 'Tag', exact: true }).click();
  await page.getByRole('textbox', { name: 'Tag name' }).fill(tag);
  await page.getByRole('button', { name: 'Add tag', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Remove tag ' + tag }),
  ).toBeVisible();
  await page.goto('/settings/app/tags');
  await page.getByLabel('Actions for ' + tag, { exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Delete', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Merge into another tag' }).click();
  dialog = page.getByRole('dialog', { name: `Merge ${tag} into another tag` });
  await dialog
    .getByLabel('Merge into')
    .selectOption({ label: fixture.tags + '-checkout' });
  await dialog.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(
    page.getByRole('rowheader', { name: tag, exact: true }),
  ).toHaveCount(0);
  await page.goto(itemRoute(fixture.story));
  await expect(
    page.getByRole('button', {
      name: 'Remove tag ' + fixture.tags + '-checkout',
    }),
  ).toHaveCount(1);
});

test('moves Teams with comments, converts layout with History and duplicates with Undo', async ({
  page,
  request,
}) => {
  await page.goto(itemRoute(fixture.lite));
  for (const body of ['First discussion entry', 'Second discussion entry']) {
    await page.getByRole('textbox', { name: 'Add a comment' }).fill(body);
    await page.getByRole('button', { name: 'Post comment' }).click();
    await expect(page.getByText(body, { exact: true })).toBeVisible();
  }
  await workItemAction(page, 'Move to team');
  let dialog = page.getByRole('dialog', { name: 'Move to another team' });
  await chooseOption(dialog, 'Team', fixture.prefix + ' Adjacent');
  await dialog.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(
    page
      .getByRole('complementary', { name: 'Planning and status' })
      .getByText(fixture.prefix + ' Adjacent', { exact: true }),
  ).toBeVisible();
  await workItemAction(page, 'Move to team');
  dialog = page.getByRole('dialog', { name: 'Move to another team' });
  await expect(dialog.getByRole('button', { name: /^ART:/ })).toContainText(
    fixture.prefix + ' ART',
  );
  await chooseOption(dialog, 'ART', fixture.prefix + ' Target ART');
  await expect(dialog.getByRole('button', { name: /^Team:/ })).toBeEnabled();
  await chooseOption(dialog, 'Team', fixture.prefix + ' Remote');
  await chooseOption(dialog, 'Project', fixture.targetProject.name);
  await chooseOption(dialog, 'Category', fixture.targetFull.name);
  await dialog.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(
    page
      .getByRole('complementary', { name: 'Planning and status' })
      .getByText(fixture.prefix + ' Remote', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Discussion' }).getByRole('listitem'),
  ).toHaveText([/First discussion entry/, /Second discussion entry/]);

  await page.goto(itemRoute(fixture.story));
  await chooseOption(page, 'Category', 'Enabler');
  await expect(page.getByRole('heading', { name: 'User story' })).toHaveCount(
    0,
  );
  await chooseOption(page, 'Category', 'Feature development');
  await expect(
    page.getByText('returning customer', { exact: true }),
  ).toBeVisible();
  await workItemAction(page, 'Change type');
  dialog = page.getByRole('dialog', { name: 'Change to a bug?' });
  await expect(
    dialog.getByText('returning customer', { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Change to bug', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Environment', exact: true }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  const history = page.getByRole('region', { name: 'History timeline' });
  await expect(history).toContainText('Changed work item type');
  const times = await history
    .locator('time')
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('datetime') ?? ''),
    );
  expect(times).toEqual([...times].sort().reverse());
  await history.getByText('Dropped fields', { exact: true }).click();
  await expect(
    history.getByText('returning customer', { exact: true }),
  ).toBeVisible();

  await workItemAction(page, 'Duplicate');
  dialog = page.getByRole('dialog', { name: 'Duplicate work item' });
  await dialog
    .getByRole('textbox', { name: 'Title', exact: true })
    .fill(fixture.prefix + ' Temporary copy');
  await dialog.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(
    page.getByRole('heading', {
      name: fixture.prefix + ' Temporary copy',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: /^Related work item/ }),
  ).toHaveCount(0);
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  await expect(
    page.getByRole('link', { name: /^Related work item/ }),
  ).toHaveAttribute('href', itemRoute(fixture.story));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(fixture.story.id + '$'));
  await expect(
    page.getByRole('heading', { name: fixture.story.title, exact: true }),
  ).toBeVisible();
  await workItemRequest(
    request,
    'registry/features/' + fixture.feature.id,
    'DELETE',
    undefined,
    409,
  );
  await workItemRequest(
    request,
    'registry/projects/' + fixture.project.id,
    'DELETE',
    undefined,
    409,
  );
});

test('commits a keyboard-edited Target date once and cancels incomplete edits', async ({
  page,
  request,
}) => {
  const item = fixture.lite;
  const endpoint = `work-items/${item.id}`;
  const original = '2026-12-17';
  await workItemRequest(request, endpoint, 'PATCH', { targetDate: original });
  await page.goto(itemRoute(item));

  const field = page.getByLabel('Target date', { exact: true });
  await expect(field).toHaveValue(original);
  await field.press('ArrowUp');
  await field.press('ArrowUp');
  const edited = await field.inputValue();
  expect(edited).not.toBe(original);
  expect(edited).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(await workItemRequest(request, endpoint)).toMatchObject({
    targetDate: original,
  });
  await field.press('Enter');
  await expect
    .poll(() => workItemRequest(request, endpoint))
    .toMatchObject({
      targetDate: edited,
    });

  await field.press('2');
  await field.press('0');
  await expect(field).not.toHaveValue(edited);
  expect(await workItemRequest(request, endpoint)).toMatchObject({
    targetDate: edited,
  });
  await field.press('Escape');
  await expect(field).toHaveValue(edited);
  await field.press('Backspace');
  await expect(field).toHaveValue('');
  await page.getByRole('button', { name: /^Milestone:/ }).focus();
  await expect(field).toHaveValue(edited);
  expect(await workItemRequest(request, endpoint)).toMatchObject({
    targetDate: edited,
  });
});

test('handles Bug root cause, Close advisory, Reopen, Remove and Restore', async ({
  page,
}) => {
  await page.goto(itemRoute(fixture.defect));
  await expect(
    page.getByRole('button', { name: 'Type: Not identified yet' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Edit root cause', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Cause', exact: true })
    .fill('Unsaved edit');
  await page.getByRole('button', { name: 'Close bug', exact: true }).click();
  const advisory = page.getByRole('dialog', { name: 'Close bug?' });
  await expect(advisory.getByText('Regression tested')).toBeVisible();
  await advisory.getByRole('button', { name: 'Close anyway' }).click();
  await expect(
    page.getByRole('button', { name: 'State: Closed' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('textbox', { name: 'Cause', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Edit root cause', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Reopen', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'State: Verification' }),
  ).toBeVisible();
  await chooseOption(page, 'Type', 'Code');
  await page
    .getByRole('button', { name: 'Edit root cause', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Cause', exact: true })
    .fill('The refresh event fired twice.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(
    page.getByText('The refresh event fired twice.', { exact: true }),
  ).toBeVisible();
  await workItemAction(page, 'Remove');
  const remove = page.getByRole('dialog', { name: 'Remove work item?' });
  await chooseOption(remove, 'Reason', 'Not reproducible');
  await remove.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'State: Removed' }),
  ).toBeVisible();
  await chooseOption(page, 'State', 'Removed');
  await expect(remove).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'State: Removed' }),
  ).toBeVisible();
  await chooseOption(page, 'State', 'Triage');
  await expect(
    page.getByRole('button', { name: 'State: Triage' }),
  ).toBeVisible();
});

test('checks page and modal parity, Glossary destinations, and axe at three widths', async ({
  page,
}) => {
  async function audit() {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
    ).toEqual([]);
  }
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 920 });
    await page.goto(`/work-items?projectId=${fixture.project.id}`);
    await expect(page.getByRole('table', { name: 'Work items' })).toBeVisible();
    await audit();
    const modal = await openItem(page, fixture.story);
    await audit();
    await modal.getByRole('link', { name: 'Open as page' }).click();
    await expect(page).toHaveURL(new RegExp(fixture.story.id + '$'));
    await expect(
      page.getByRole('heading', { name: fixture.story.title, exact: true }),
    ).toBeVisible();
    await audit();
    await expect(
      page.getByRole('navigation', { name: 'Work item location' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Sprint board', exact: true }),
    ).toBeDisabled();
    const actions = page.getByLabel('Work item actions', { exact: true });
    await actions.click();
    await expect(actions.locator('..').getByRole('button')).toHaveText([
      'Duplicate',
      'Change type',
      'Move to team',
      'Follow',
      'Remove',
      /^Delete/,
    ]);
    await expect(
      page.getByRole('button', { name: 'Follow', exact: true }),
    ).toBeDisabled();
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Team backlog', exact: true }).click();
    await expect(
      page.locator('[data-backlog-row="' + fixture.story.workItemKey + '"]'),
    ).toBeVisible();
    await page.goto('/settings/team/work-item-templates');
    await expect(page.getByRole('tab', { name: 'Full story' })).toBeVisible();
    await audit();
    await page.goto('/settings/app/tags');
    await expect(page.getByRole('table', { name: 'App tags' })).toBeVisible();
    await audit();
  }
  await page.goto(itemRoute(fixture.defect));
  await page.getByRole('button', { name: 'Root cause', exact: true }).click();
  const card = page.getByRole('region', {
    name: 'Root Cause glossary definition',
  });
  const glossaryLink = card.getByRole('link', { name: /Open in Glossary/ });
  await expect(glossaryLink).toHaveAttribute('href', '/glossary#root-cause');
  await glossaryLink.hover();
  await glossaryLink.click();
  await expect(page).toHaveURL(/\/glossary#root-cause$/);
  await expect(
    page.getByRole('link', { name: /^Work item · Bug/ }),
  ).toHaveAttribute('href', '/work-items');
});
