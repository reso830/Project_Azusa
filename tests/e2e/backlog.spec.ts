import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import type { TeamBacklogView } from '@/domain/backlog';
import { formatLocalDate } from '@/domain/calendar/iso-week';
import {
  backlogRow,
  backlogSection,
  openBacklog,
  seedBacklog,
  type BacklogFixture,
} from '../support/backlog-browser-fixture';
import {
  chooseOption,
  startCreation,
  workItemRequest,
} from '../support/work-items-browser-fixture';

let f: BacklogFixture;
test.use({ actionTimeout: 15_000 });
test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000);
  f = await seedBacklog(request, 'Backlog journeys');
});
test.afterAll(async ({ request }) => {
  test.setTimeout(120_000);
  await f?.cleanup(request);
});

async function move(
  page: Page,
  item: { workItemKey: string },
  destination: string,
) {
  const trigger = backlogRow(page, item).getByLabel(`Move ${item.workItemKey}`);
  await expect(trigger).not.toHaveAttribute('aria-disabled', 'true');
  await trigger.click();
  await expect(trigger.locator('..')).toHaveJSProperty('open', true);
  const destinationButton = backlogRow(page, item).getByRole('button', {
    name: destination,
    exact: true,
  });
  await expect(destinationButton).toBeEnabled();
  await destinationButton.click();
  await expect(
    page.getByRole('status').filter({ hasText: item.workItemKey }),
  ).toBeVisible();
  await expect(
    page
      .locator('[aria-busy]')
      .filter({ has: page.locator('[data-section-kind="backlog"]') }),
  ).toHaveAttribute('aria-busy', 'false');
}
async function drag(
  page: Page,
  source: Locator,
  target: Locator,
  bottom = false,
) {
  await source.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 8, {
    steps: 3,
  });
  await page.mouse.move(
    to.x + to.width / 2,
    to.y + (bottom ? to.height - 4 : 4),
    { steps: 12 },
  );
  await page.mouse.up();
}
const sectionKeys = (page: Page, name: string) =>
  backlogSection(page, name).locator('[data-backlog-row]');

test('grouping, accessible reordering, guarded movement, feature details and modal refresh', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const removed = await workItemRequest<WorkItemDetail>(
    request,
    'work-items',
    'POST',
    {
      title: 'Removed fixture',
      teamId: f.team.id,
      projectId: f.project.id,
      categoryId: f.full.id,
    },
  );
  await workItemRequest(
    request,
    `work-items/${removed.id}/remove`,
    'POST',
    { reason: 'Not needed anymore' },
    200,
  );
  await page.setViewportSize({ width: 1440, height: 1100 });
  await openBacklog(page, f);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Team backlog', exact: true }).click();
  await expect(backlogSection(page, 'Sprint ended')).toContainText('ENDED');
  await expect(backlogSection(page, 'Sprint prefill')).toContainText('CURRENT');
  await expect(backlogSection(page, 'Sprint upcoming')).toContainText(
    'UPCOMING',
  );
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Open the Sprint board' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Plan Sprint upcoming' }),
  ).toBeDisabled();
  await backlogRow(page, f.stretch)
    .getByRole('button', { name: f.feature.featureKey + ' ' + f.feature.name })
    .click();
  const featureDialog = page.getByRole('dialog', { name: 'Feature details' });
  await expect(featureDialog.getByLabel('Feature title')).toHaveValue(
    f.feature.name,
  );
  await featureDialog
    .getByRole('button', { name: 'Close', exact: true })
    .click();
  await expect(backlogRow(page, f.closed)).toBeVisible();
  await expect(backlogRow(page, f.other)).toHaveCount(0);
  await expect(backlogRow(page, removed)).toHaveCount(0);
  await page.getByRole('button', { name: /^Team: .*Switch Team/ }).click();
  await page
    .getByRole('menuitemradio', { name: f.prefix + ' Adjacent', exact: true })
    .click();
  await expect(backlogRow(page, f.story)).toHaveCount(0);
  await page.getByRole('button', { name: /^Team: .*Switch Team/ }).click();
  await page
    .getByRole('menuitemradio', { name: f.prefix + ' Team', exact: true })
    .click();
  await expect(backlogRow(page, f.story)).toBeVisible();
  await expect(sectionKeys(page, 'Sprint ended')).toHaveCount(3);
  const keys = () =>
    sectionKeys(page, 'Sprint ended').evaluateAll((rows) =>
      rows.map((row) => row.getAttribute('data-backlog-row')),
    );
  await move(page, f.endedA, 'Move down');
  await expect
    .poll(keys)
    .toEqual([
      f.endedB.workItemKey,
      f.endedA.workItemKey,
      f.closed.workItemKey,
    ]);
  await move(page, f.endedA, 'Move up');
  await expect
    .poll(keys)
    .toEqual([
      f.endedA.workItemKey,
      f.endedB.workItemKey,
      f.closed.workItemKey,
    ]);
  await drag(
    page,
    backlogRow(page, f.endedA).getByRole('button', {
      name: `Reorder ${f.endedA.workItemKey}`,
    }),
    backlogRow(page, f.endedB),
    true,
  );
  await expect
    .poll(keys)
    .toEqual([
      f.endedB.workItemKey,
      f.endedA.workItemKey,
      f.closed.workItemKey,
    ]);
  const handle = backlogRow(page, f.endedA).getByRole('button', {
    name: `Reorder ${f.endedA.workItemKey}`,
  });
  await handle.focus();
  await handle.press('Space');
  await expect(backlogRow(page, f.endedA)).toHaveAttribute(
    'data-dragging',
    'true',
  );
  // The keyboard sensor ignores arrow keys until it has measured the row,
  // which it reports by announcing the row's own position.
  await expect(
    page
      .locator('[role="status"]')
      .filter({ hasText: `Over ${f.endedA.workItemKey}.` }),
  ).toBeAttached();
  await handle.press('ArrowUp');
  await expect(
    page
      .locator('[role="status"]')
      .filter({ hasText: `Over ${f.endedB.workItemKey}.` }),
  ).toBeAttached();
  await handle.press('Space');
  await expect
    .poll(keys)
    .toEqual([
      f.endedA.workItemKey,
      f.endedB.workItemKey,
      f.closed.workItemKey,
    ]);
  await page.reload();
  await expect
    .poll(keys)
    .toEqual([
      f.endedA.workItemKey,
      f.endedB.workItemKey,
      f.closed.workItemKey,
    ]);
  await backlogRow(page, f.closed)
    .getByLabel(`Move ${f.closed.workItemKey}`)
    .click();
  await expect(
    backlogRow(page, f.closed).getByText('Move to', { exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await drag(
    page,
    backlogRow(page, f.closed).getByRole('button', {
      name: `Reorder ${f.closed.workItemKey}`,
    }),
    backlogSection(page, 'Sprint empty'),
  );
  await expect(page.locator('p[role=alert]')).toContainText('Reopen');
  await drag(
    page,
    backlogRow(page, f.stretch).getByRole('button', {
      name: `Reorder ${f.stretch.workItemKey}`,
    }),
    backlogSection(page, 'Sprint ended'),
  );
  await expect(page.locator('p[role=alert]')).toContainText('cannot accept');
  await backlogRow(page, f.stretch)
    .getByLabel(`Move ${f.stretch.workItemKey}`)
    .click();
  await expect(
    page.getByRole('button', { name: 'Sprint ended', exact: true }),
  ).toHaveCount(1);
  await backlogRow(page, f.stretch)
    .getByRole('button', { name: 'Sprint upcoming', exact: true })
    .click();
  await expect(
    backlogSection(page, 'Sprint upcoming').locator(
      `[data-backlog-row="${f.stretch.workItemKey}"]`,
    ),
  ).toBeVisible();
  const detail = await workItemRequest<WorkItemDetail>(
    request,
    `work-items/${f.stretch.id}`,
  );
  expect(detail).toMatchObject({
    commitmentType: 'committed',
    stretchReason: null,
    sizeSp: f.stretch.sizeSp,
    piId: f.pi.id,
  });
  expect(
    detail.history.filter((h) => h.summary.includes('Stretch reset')),
  ).toHaveLength(1);
  await move(page, f.stretch, 'Backlog');
  const toast = page
    .getByRole('status')
    .filter({ hasText: f.stretch.workItemKey + ' moved to Backlog.' });
  await expect(toast).toHaveCSS('position', 'fixed');
  await expect(toast).toBeHidden({ timeout: 6000 });
  await expect(
    backlogSection(page, 'Backlog').locator(
      `[data-backlog-row="${f.stretch.workItemKey}"]`,
    ),
  ).toBeVisible();
  expect(
    await workItemRequest<WorkItemDetail>(
      request,
      `work-items/${f.stretch.id}`,
    ),
  ).toMatchObject({ piId: f.pi.id, sprintId: null });
  await backlogSection(page, 'Sprint empty').getByRole('button').click();
  await drag(
    page,
    backlogRow(page, f.backlog).getByRole('button', {
      name: `Reorder ${f.backlog.workItemKey}`,
    }),
    backlogSection(page, 'Sprint empty'),
  );
  await expect(backlogSection(page, 'Sprint empty')).toContainText('1 item');
  await backlogSection(page, 'Sprint empty').getByRole('button').click();
  await expect(backlogRow(page, f.backlog)).toBeVisible();
  const visibleBacklog = () =>
    sectionKeys(page, 'Backlog').evaluateAll((rows) =>
      rows.map((row) => row.getAttribute('data-backlog-row')),
    );
  await move(page, f.lite, 'Move down');
  await expect
    .poll(visibleBacklog)
    .toEqual([f.defect.workItemKey, f.lite.workItemKey, f.stretch.workItemKey]);
  await drag(
    page,
    backlogRow(page, f.lite).getByRole('button', {
      name: `Reorder ${f.lite.workItemKey}`,
    }),
    backlogRow(page, f.defect),
  );
  await expect
    .poll(visibleBacklog)
    .toEqual([f.lite.workItemKey, f.defect.workItemKey, f.stretch.workItemKey]);
  await expect(backlogRow(page, f.endedA)).toBeVisible();
  await workItemRequest(request, `work-items/${f.endedA.id}`, 'PATCH', {
    title: 'Server changed title',
  });
  const authoritative = await workItemRequest<TeamBacklogView>(
    request,
    `backlog?teamId=${f.team.id}&piId=${f.pi.id}`,
  );
  const endedItems = authoritative.sections.find(
    (section) => section.sprintId === f.ended.id,
  )!.items;
  const changed = endedItems.find((item) => item.id === f.endedA.id)!;
  const anchor = endedItems.find((item) => item.id === f.closed.id)!;
  await workItemRequest(
    request,
    'backlog/move',
    'POST',
    {
      workItemId: changed.id,
      teamId: f.team.id,
      piId: f.pi.id,
      tz: 'Asia/Manila',
      expectedMutationVersion: changed.mutationVersion,
      targetSprintId: f.ended.id,
      placement: {
        mode: 'after',
        anchorItemId: anchor.id,
        expectedAnchorMutationVersion: anchor.mutationVersion,
      },
    },
    200,
  );
  await backlogRow(page, f.endedA)
    .getByLabel(`Move ${f.endedA.workItemKey}`)
    .click();
  await page.getByRole('button', { name: 'Move down', exact: true }).click();
  await expect(page.locator('p[role=alert]')).toBeVisible();
  await expect(backlogRow(page, f.endedA)).toContainText(
    'Server changed title',
  );
  await expect
    .poll(keys)
    .toEqual([
      f.endedB.workItemKey,
      f.closed.workItemKey,
      f.endedA.workItemKey,
    ]);
  await backlogRow(page, f.lite)
    .getByLabel(`Move ${f.lite.workItemKey}`)
    .click();
  await workItemRequest(request, `work-items/${f.defect.id}`, 'DELETE');
  await backlogRow(page, f.lite)
    .getByRole('button', { name: 'Move down', exact: true })
    .click();
  await expect(backlogRow(page, f.defect)).toHaveCount(0);
  await expect(page.locator('p[role=alert]')).toBeVisible();
  await move(page, f.endedA, 'Backlog');
  await move(page, f.endedB, 'Backlog');
  await expect(backlogSection(page, 'Sprint ended')).toHaveCount(0);
  await page.getByRole('button', { name: '+ Work item', exact: true }).click();
  const category = page.locator('label[data-tip]').first();
  await category.click();
  const tip = () =>
    category.evaluate((el) => getComputedStyle(el, '::after').content);
  await expect.poll(tip).toContain('workflow');
  await page.mouse.move(1, 1);
  await expect.poll(tip).toBe('none');
  const draft = await startCreation(page, f, 'Enabler');
  await chooseOption(draft, 'Project', f.project.name);
  await draft
    .getByRole('textbox', { name: 'Title', exact: true })
    .fill('New backlog entry');
  await draft.getByRole('button', { name: 'Create', exact: true }).click();
  const modal = page.getByRole('dialog', { name: /work item/i });
  await expect(
    modal.getByRole('heading', { name: 'New backlog entry' }),
  ).toBeVisible();
  await expect(
    page.locator('[data-section-kind="backlog"] [data-backlog-row]').last(),
  ).toContainText('New backlog entry');
  await chooseOption(modal, 'Size', '8 SP');
  await expect(
    page.locator('[data-section-kind="backlog"] [data-backlog-row]').last(),
  ).toContainText('08 SP');
  await expect(modal).toBeVisible();
  await modal
    .getByRole('button', { name: 'Close work item', exact: true })
    .click();
  await backlogRow(page, f.story)
    .getByRole('button', { name: f.story.title, exact: true })
    .click();
  await expect(
    modal.getByRole('heading', { name: f.story.title }),
  ).toBeVisible();
  await chooseOption(modal, 'Size', '13 SP');
  await expect(backlogRow(page, f.story)).toContainText('13 SP');
  await modal
    .getByRole('button', { name: 'Close work item', exact: true })
    .click();
  await page.getByRole('button', { name: /^PI: .*Switch PI/ }).click();
  await page
    .getByRole('menu', { name: 'Switch PI' })
    .getByRole('menuitemradio', { name: /^PI next\b/ })
    .click();
  await expect(backlogRow(page, f.other)).toBeVisible();
  await expect(backlogRow(page, f.story)).toHaveCount(0);
});

test('browser date clock reaches Backlog and both F007 pickers and writes', async ({
  browser,
  request,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const server = await workItemRequest<TeamBacklogView>(
    request,
    `backlog?teamId=${f.team.id}&piId=${f.pi.id}`,
  );
  const zone = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'].find(
    (tz) =>
      formatLocalDate(new Date(), tz).replaceAll('/', '-') !== server.today,
  )!;
  expect(zone).toBeTruthy();
  const context = await browser.newContext({ baseURL, timezoneId: zone });
  try {
    const page = await context.newPage();
    const seen: string[] = [];
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (
        url.pathname.startsWith('/api/work-items') ||
        url.pathname === '/api/backlog'
      ) {
        if (url.searchParams.get('tz') === zone)
          seen.push(`${req.method()} ${url.pathname}`);
      }
    });
    const response = page.waitForResponse(
      (res) =>
        res.url().includes(`teamId=${f.team.id}`) &&
        res.url().includes('/api/backlog?'),
    );
    await openBacklog(page, f);
    expect(((await (await response).json()) as TeamBacklogView).today).toBe(
      formatLocalDate(new Date(), zone).replaceAll('/', '-'),
    );
    await page
      .getByRole('button', { name: '+ Work item', exact: true })
      .click();
    const draft = await startCreation(page, f, 'Enabler');
    await chooseOption(draft, 'Project', f.project.name);
    await draft
      .getByRole('button', { name: /^Sprint:/ })
      .first()
      .click();
    await expect(
      draft.getByRole('option', { name: /Sprint ended/ }),
    ).toHaveCount(0);
    await draft.getByRole('option', { name: /Sprint upcoming/ }).click();
    await draft
      .getByRole('textbox', { name: 'Title', exact: true })
      .fill('Timezone parity');
    await draft.getByRole('button', { name: 'Create', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Work item details' });
    await expect(
      modal.getByRole('heading', { name: 'Timezone parity' }),
    ).toBeVisible();
    await modal
      .getByRole('button', { name: /^Sprint:/ })
      .first()
      .click();
    await expect(
      modal.getByRole('option', { name: /Sprint ended/ }),
    ).toHaveCount(0);
    await modal.getByRole('option', { name: /Sprint empty/ }).click();
    await expect(
      page
        .locator('[aria-label="Sprint empty"] [data-backlog-row]')
        .filter({ hasText: 'Timezone parity' }),
    ).toHaveCount(1);
    const close = modal.getByRole('button', {
      name: 'Close enabler',
      exact: true,
    });
    const reopen = modal.getByRole('button', { name: 'Reopen', exact: true });
    const advisory = page.getByRole('dialog', { name: 'Close enabler?' });
    await close.click();
    await expect(reopen.or(advisory)).toBeVisible();
    if (await advisory.isVisible())
      await advisory.getByRole('button', { name: 'Close anyway' }).click();
    await reopen.click();
    await expect(close).toBeVisible();
    await modal
      .getByRole('button', { name: /^Sprint:/ })
      .first()
      .click();
    await expect(
      modal.getByRole('option', { name: /Sprint ended/ }),
    ).toHaveCount(0);
    await expect(
      modal.getByRole('option', { name: /Sprint upcoming/ }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    expect(seen).toContain('GET /api/backlog');
    expect(seen).toContain('GET /api/work-items/draft-options');
    expect(seen).toContain('POST /api/work-items');
    expect(seen.some((entry) => entry.startsWith('GET /api/work-items/'))).toBe(
      true,
    );
    expect(
      seen.some((entry) => entry.startsWith('PATCH /api/work-items/')),
    ).toBe(true);
    expect(
      seen.some((entry) =>
        /^POST \/api\/work-items\/[^/]+\/close$/.test(entry),
      ),
    ).toBe(true);
    expect(
      seen.some((entry) =>
        /^POST \/api\/work-items\/[^/]+\/reopen$/.test(entry),
      ),
    ).toBe(true);
  } finally {
    await context.close();
  }
});

test('no axe violations at supported viewport widths', async ({ page }) => {
  test.setTimeout(120_000);
  await openBacklog(page, f);
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 920 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
      [],
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.goto('/glossary#team-backlog');
  await expect(
    page
      .getByRole('region', { name: 'Terms', exact: true })
      .locator('[aria-current="true"]'),
  ).toBeInViewport({ ratio: 0.99 });
  const glossaryLink = page
    .locator('a[href="/backlog"]')
    .filter({ hasText: 'Team backlog' });
  await expect(glossaryLink).toBeVisible();
  await glossaryLink.click();
  await expect(page).toHaveURL(/\/backlog$/);
});
