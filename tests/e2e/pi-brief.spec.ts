import {
  test as base,
  expect,
  type Page,
  type Locator,
} from '@playwright/test';
import { accessible } from './pi-brief-axe';
import type { PiBriefView } from '@/domain/pi-brief';
import {
  seedWorkItems,
  workItemRequest,
  type WorkItemsBrowserFixture,
} from '../support/work-items-browser-fixture';
import { capacityBrowserIds as ids } from '../support/capacity-browser-fixture';
import { impactJourneys } from './pi-brief-impact';
import { cardJourneys } from './pi-brief-cards';

impactJourneys();
cardJourneys();

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true });
const radio = (scope: Locator, name: string) =>
  scope.getByRole('radio', { name, exact: true });

async function selectContext(
  page: Page,
  trainId: string,
  teamId: string,
  piId: string,
) {
  await page.addInitScript(
    (selection) => {
      sessionStorage.setItem('azusa:launch-handled', '1');
      localStorage.setItem(
        'azusa:active-context:v1',
        JSON.stringify(selection),
      );
    },
    { trainId, teamId, piId, explicit: true },
  );
}

const test = base.extend<{ brief: WorkItemsBrowserFixture }>({
  brief: async ({ page, request }, runFixture, testInfo) => {
    const f = await seedWorkItems(
      request,
      'PI brief ' + testInfo.testId.slice(-8),
    );
    const { id: teamId } = f.team,
      { id: piId } = f.pi;
    await selectContext(page, f.train.id, teamId, piId);
    try {
      await runFixture(f);
    } finally {
      // Also clean up a failed mid-dialog run before removing the Team and PI.
      const view = await workItemRequest<PiBriefView>(
        request,
        'pi-brief?' + new URLSearchParams({ teamId, piId }),
      );
      for (const row of view.objectives.items)
        await workItemRequest(
          request,
          'pi-brief/objectives/' + row.id,
          'DELETE',
          {
            confirmed: true,
            expectedMutationVersion: row.mutationVersion,
            expectedLinkedFeatureIds: row.features.map((f) => f.id),
          },
        );
      for (const row of view.risks.items)
        await workItemRequest(request, 'pi-brief/risks/' + row.id, 'DELETE', {
          confirmed: true,
          expectedMutationVersion: row.mutationVersion,
        });
      await f.cleanup(request);
    }
  },
});
test.beforeEach(async ({ page }) => {
  test.setTimeout(150000);
  page.setDefaultTimeout(15000);
});

test('Glossary opens the live brief, context changes reset drafts, and retry respects an archived PI', async ({
  page,
  brief,
  request,
}) => {
  await page.goto('/glossary#team-pi-brief');
  await page.locator('article a[href="/pi-brief"]').click();
  await expect(page).toHaveURL(/\/pi-brief$/);
  const add = button(page, '+ Objective');
  await expect(page.getByText('No PI objectives yet.')).toBeVisible();
  const vote = page.locator('section[aria-labelledby="brief-confidence"]');
  await expect(vote).toContainText('No votes recorded yet');
  await expect(vote).not.toContainText('0.0');
  await expect(
    page.getByRole('button', { name: /^(Export|Present|Lock|Unlock)\b/ }),
  ).toHaveCount(0);
  await expect(page.getByText(/Step [1-9] of/)).toHaveCount(0);
  await add.focus();
  await page.keyboard.press('Enter');
  const objective = page.getByRole('textbox', { name: 'Objective' });
  await objective.fill('Local draft');
  await page.keyboard.press('Tab');
  // Tabbing to Commitment opens its glossary definition above the modal.
  const definition = page.getByRole('region', { name: /glossary definition/ });
  await expect(definition).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(definition).toBeHidden();
  await expect(objective).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  const team = page.getByRole('button', { name: /^Team: .*Switch Team/ });
  await team.click();
  const switched = page.waitForResponse(
    (r) =>
      r.url().includes('/api/pi-brief?') && r.url().includes(brief.adjacent.id),
  );
  await page
    .getByRole('menuitemradio', {
      name: brief.prefix + ' Adjacent',
      exact: true,
    })
    .click();
  await switched;
  await add.click();
  await expect(objective).toHaveValue('');
  await page.keyboard.press('Escape');
  await page.route(
    '**/api/pi-brief?*',
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: { message: 'Brief fetch interrupted' } },
      }),
    { times: 1 },
  );
  await page.reload();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Brief fetch interrupted' }),
  ).toBeVisible();
  // Archiving after context resolution leaves this already-open page in read-only mode.
  const piPath = 'organization/pis/' + brief.pi.id;
  await workItemRequest(request, piPath, 'PATCH', { recordStatus: 'archived' });
  try {
    await button(page, 'Retry').click();
    await expect(page.getByText(/Viewing archived .*read-only/)).toBeVisible();
    for (const action of [
      '+ Objective',
      '+ Add comment',
      'Record vote',
      '+ Risk',
      '+ Dependency',
    ])
      await expect(button(page, action)).toHaveCount(0);
  } finally {
    await workItemRequest(request, piPath, 'PATCH', { recordStatus: 'active' });
  }
  await team.click();
  await page
    .getByRole('menuitemradio', { name: brief.prefix + ' Remote', exact: true })
    .click();
  await expect(
    page.getByText(/Select a Team and PI to view the brief/),
  ).toBeVisible();
});

test('Saving an objective sorts by commitment and descending BV immediately and on return', async ({
  page,
  request,
  brief: f,
}) => {
  for (const [text, commitment, bvPlanned] of [
    ['Later', 'uncommitted', 4],
    ['First', 'committed', 7],
    ['Stretch', 'uncommitted', 10],
  ] as const) {
    await workItemRequest(request, 'pi-brief/objectives', 'POST', {
      teamId: f.team.id,
      piId: f.pi.id,
      text,
      commitment,
      bvPlanned,
      featureIds: [],
    });
  }
  await page.goto('/pi-brief');
  await button(page, '+ Objective').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Objective' }).fill('New priority');
  await radio(dialog, '9').click();
  await button(dialog, 'Add objective').click();
  const rows = page
    .getByRole('list', { name: 'PI objective rows' })
    .getByRole('listitem');
  const order = ['New priority', 'First', 'Stretch', 'Later'];
  await expect(rows).toHaveCount(4);
  await expect(rows).toContainText(order);
  await page.goto('/glossary');
  await page.goto('/pi-brief');
  await expect(rows).toHaveCount(4);
  await expect(rows).toContainText(order);
});

test('Objectives cover featureless and multi-feature plans, cancel, reload and confirmed deletion', async ({
  page,
  request,
  brief: f,
}) => {
  const { feature: extra } = await workItemRequest<{
    feature: { id: string; name: string; featureKey: string };
  }>(request, 'registry/features', 'POST', {
    name: 'Other outcome',
    projectId: f.project.id,
    owningTeamId: f.team.id,
    piId: f.pi.id,
    colorToken: 'sky',
  });
  const extraPath = 'registry/features/' + extra.id;
  let deleted = false;
  try {
    await page.goto('/pi-brief');
    const totals = page.locator(
      '[aria-labelledby="brief-objectives"] header + p',
    );
    await expect(totals).toHaveText(/0\s*BV$/);
    const dialog = page.getByRole('dialog');
    const rows = page.getByRole('list', { name: 'PI objective rows' });
    const edit = button(page, 'Edit objective: Ship safely');
    await button(page, '+ Objective').click();
    const title = dialog.getByRole('textbox', { name: 'Objective' });
    await title.fill('Ship safely');
    const blocked = button(dialog, 'Add objective');
    await expect(blocked).toBeDisabled();
    await blocked.focus();
    await expect(blocked.locator('[popover]')).toBeVisible();
    await blocked.press('Enter');
    await expect(title).toHaveValue('Ship safely');
    await expect(
      dialog
        .getByRole('radiogroup', { name: 'Business value' })
        .getByRole('radio'),
    ).toHaveCount(10);
    await radio(dialog, '1').click();
    await accessible(page);
    await button(dialog, 'Add objective').click();
    await expect(totals).toHaveText(/1\s*BV committed\s*·\s*0 uncommitted/);
    await expect(rows).toContainText('No feature · Platform Hygiene');
    await button(totals, 'uncommitted').focus();
    await expect(
      page.locator('a[href="/glossary#uncommitted-objective"]'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(rows).toContainText('Committed');
    await rows.getByText('Ship safely', { exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await edit.click();
    await title.fill('Cancelled text');
    await button(dialog, 'Cancel').click();
    await edit.click();
    await expect(title).toHaveValue('Ship safely');
    await radio(dialog, 'Uncommitted').click();
    await radio(dialog, '10').click();
    for (const name of [f.feature.name, extra.name]) {
      const picker = dialog.getByRole('combobox');
      await picker.fill(name);
      await expect(dialog.getByRole('listbox')).toHaveAttribute(
        'aria-multiselectable',
        'true',
      );
      await picker.press('Enter');
    }
    await expect(
      dialog
        .getByRole('list', { name: 'Linked features' })
        .getByRole('listitem'),
    ).toHaveCount(2);
    await expect(
      dialog
        .getByRole('list', { name: 'Linked features' })
        .getByRole('listitem')
        .first(),
    ).toHaveCSS('border-top-width', '0px');
    await button(dialog, 'Save').click();
    await expect(rows).toContainText('Uncommitted');
    await expect(totals).toHaveText(/0\s*BV committed\s*·\s*10 uncommitted/);
    await page.reload();
    for (const name of [f.feature.name, extra.name])
      await expect(rows).toContainText(name);
    await expect(rows).toContainText('10');
    await edit.click();
    await button(dialog, 'Delete objective').click();
    await expect(dialog).toContainText('features stay');
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await button(dialog, 'Cancel').press('Enter');
    await expect(title).toBeFocused();
    await button(dialog, 'Delete objective').press('Enter');
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await button(dialog, 'Delete objective').click();
    await expect(page.getByText('No PI objectives yet.')).toBeVisible();
    await expect(totals).toHaveText(/0\s*BV$/);
    for (const name of [f.feature.name, extra.name])
      await expect(page.getByRole('list', { name: 'Features' })).toContainText(
        name,
      );
    // A concurrent Feature deletion changes the links without bumping the objective version.
    await workItemRequest(request, 'pi-brief/objectives', 'POST', {
      teamId: f.team.id,
      piId: f.pi.id,
      text: 'Ship safely',
      commitment: 'committed',
      bvPlanned: 5,
      featureIds: [extra.id],
    });
    await page.reload();
    await edit.click();
    const confirm = button(dialog, 'Delete objective');
    await confirm.click();
    await expect(dialog).toContainText(extra.featureKey);
    const { previewRevision } = await workItemRequest<{
      previewRevision: string;
    }>(request, extraPath + '/impact?action=delete');
    await workItemRequest(request, extraPath, 'DELETE', {
      expectedImpactPreviewRevision: previewRevision,
    });
    deleted = true;
    const conflict = page.waitForResponse(
      (r) =>
        r.url().includes('/api/pi-brief/objectives/') &&
        r.request().method() === 'DELETE',
    );
    await confirm.click();
    expect((await conflict).status()).toBe(409);
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(dialog).not.toContainText(extra.featureKey);
    await confirm.click();
    await expect(page.getByText('No PI objectives yet.')).toBeVisible();
  } finally {
    if (!deleted) await workItemRequest(request, extraPath, 'DELETE');
  }
});

test('Confidence tally and anonymous scored and unscored comments survive retally', async ({
  page,
  request,
}) => {
  // Append-only vote history has no delete endpoint. Use a dedicated, otherwise
  // archived context in the disposable Playwright DB, not a temporary Team.
  const art = 'organization/trains/' + ids.otherArt;
  await workItemRequest(request, art, 'PATCH', { recordStatus: 'active' });
  try {
    await selectContext(page, ids.otherArt, ids.otherTeam, ids.otherPi);
    await page.goto('/pi-brief');
    const card = page.locator('section[aria-labelledby="brief-confidence"]');
    const dialog = page.getByRole('dialog');
    await button(card, 'Record vote').click();
    // A retry against a reused server may already have a tally.
    for (const score of [1, 2, 3, 4, 5]) {
      const count = Number(
        await dialog
          .getByLabel(new RegExp('votes of ' + score + '$'))
          .innerText(),
      );
      for (let i = 0; i < count; i++)
        await button(dialog, 'One fewer ' + score).click();
    }
    await expect(button(dialog, 'Save tally')).toBeDisabled();
    await expect(dialog).not.toContainText('0.0');
    for (const score of [3, 3, 4, 4, 4, 4, 4, 5])
      await button(dialog, 'One more ' + score).click();
    await expect(dialog).toContainText('3.9');
    await accessible(page);
    await button(dialog, 'Save tally').click();
    await expect(card).toContainText('8 votes');
    await expect(card).toContainText('3.9');
    const comments = card.getByRole('list', { name: 'Vote comments' });
    for (const [text, scored] of [
      ['Need a backup', true],
      ['Ready to go', false],
    ] as const) {
      const count = await comments.getByRole('listitem').count();
      await button(card, '+ Add comment').click();
      const chip = button(dialog, 'Vote of 3');
      await chip.click();
      if (!scored) await chip.click();
      await dialog.getByLabel('Comment').fill(text);
      if (scored) await accessible(page);
      await button(dialog, 'Add comment').click();
      await expect(comments.getByRole('listitem')).toHaveCount(count + 1);
      const row = comments
        .getByRole('listitem')
        .filter({ hasText: text })
        .first();
      await expect(row).toHaveText(scored ? '3' + text : text);
      await expect(row.getByRole('img', { name: 'Vote of 3' })).toHaveCount(
        scored ? 1 : 0,
      );
    }
    await button(card, 'Record vote').click();
    await button(dialog, 'One more 5').click();
    await button(dialog, 'Save tally').click();
    await expect(card).toContainText('9 votes');
    await page.reload();
    await expect(card).toContainText('4.0');
    await expect(comments).toContainText('Need a backup');
    await expect(comments).toContainText('Ready to go');
  } finally {
    await workItemRequest(request, art, 'PATCH', { recordStatus: 'archived' });
  }
});

test('Risk lifecycle, keyboard Owner, due tabs, staged links, ROAM, independent outcomes and accessibility', async ({
  brief: f,
  page,
  request,
}) => {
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
      fullName: 'Carla Reyes',
      initials: 'CR',
      role: 'PO',
    },
  );
  try {
    const read = page.waitForRequest((r) => r.url().includes('/api/pi-brief?'));
    await page.goto('/pi-brief');
    const viewerZone = new URL((await read).url()).searchParams.get('tz');
    expect(viewerZone).toBeTruthy();
    const write = (method: string) =>
      page.waitForRequest(
        (r) => r.method() === method && r.url().includes('/api/pi-brief/risks'),
      );
    const rows = page.getByRole('list', { name: 'Risk rows' });
    const dialog = page.locator('dialog[open]').first();
    const raise = async (title: string) => {
      await button(page, '+ Risk').click();
      await dialog.getByLabel('Risk', { exact: true }).fill(title);
      if (title === 'Gateway outage') await accessible(page);
      const post = write('POST');
      await button(dialog, 'Raise risk').click();
      expect(new URL((await post).url()).searchParams.get('tz')).toBe(
        viewerZone,
      );
      await expect(rows).toContainText(title);
    };
    await raise('Gateway outage');
    await expect(rows).toContainText('Not ROAMed');
    const edit = button(page, 'Edit risk R-01: Gateway outage');
    await expect(edit).toBeVisible();
    await rows.getByText('Gateway outage', { exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await accessible(page);
    await edit.click();
    await expect(button(dialog, 'Save')).toBeInViewport({ ratio: 1 });
    await radio(dialog, 'Resolved').click();
    await expect(
      dialog.getByLabel('Resolution', { exact: true }),
    ).toBeVisible();
    await radio(dialog, 'Accepted').click();
    await expect(dialog.getByLabel('Rationale', { exact: true })).toBeVisible();
    await radio(dialog, 'Mitigated').click();
    await dialog
      .getByLabel('Mitigation plan', { exact: true })
      .fill('Run a failover drill');
    await radio(dialog, 'Owned').click();
    const owner = dialog.getByRole('combobox', { name: 'Owner' });
    await owner.fill('CR');
    await expect(
      dialog.getByRole('option', { name: /Carla Reyes/ }),
    ).toBeVisible();
    await owner.press('Escape');
    await expect(owner).toHaveAttribute('aria-expanded', 'false');
    await owner.fill('PO');
    await expect(
      dialog.getByRole('option', { name: /Carla Reyes/ }),
    ).toBeVisible();
    await owner.press('ArrowDown');
    await owner.press('ArrowUp');
    await owner.press('Enter');
    await expect(owner).toHaveValue('Carla Reyes');
    const due = dialog.getByRole('button', { name: /^Due / });
    await due.click();
    await button(dialog, 'Date').click();
    const date = dialog.getByLabel(/^Any date in/);
    await date.fill(f.day(4));
    await expect(due).toContainText('By ');
    await date.fill('');
    await expect(due).toContainText('Choose a Sprint or a date');
    // Typing the year 2027 passes through 0002, which must not empty the field.
    await date.fill('0002' + f.day(4).slice(4));
    await expect(date).toHaveValue('0002' + f.day(4).slice(4));
    await expect(due).toContainText('Date outside PI');
    await date.fill(f.day(4));
    await expect(due).toContainText('By ');
    await date.fill('');
    await date.fill(f.day(365));
    await expect(dialog.getByRole('alert')).toContainText('Choose a date from');
    const save = button(dialog, 'Save');
    await expect(save).toBeDisabled();
    await save.press('Enter');
    await expect(save).toBeDisabled();
    await expect(due).toContainText('Date outside PI');
    await due.click();
    await expect(date).toHaveValue(f.day(365));
    await button(dialog, 'Sprint').click();
    await expect(save).toBeEnabled();
    await button(dialog, 'Date').click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(date).toHaveValue('');
    await button(dialog, 'Sprint').click();
    await dialog.getByRole('button', { name: /^Sprint prefill/ }).click();
    await expect(due).toContainText('Sprint prefill');
    const link = button(dialog, '+ Link item');
    await link.click();
    const picker = page.getByRole('dialog', { name: 'Link items' });
    await radio(picker, 'Features').click();
    await picker.getByRole('checkbox', { name: /Checkout/ }).check();
    await accessible(page);
    await button(picker, 'Cancel').click();
    await expect(dialog.getByRole('button', { name: /^Unlink/ })).toHaveCount(
      0,
    );
    await link.click();
    await expect(radio(picker, 'All')).toBeChecked();
    await radio(picker, 'Dependencies').click();
    await expect(picker.getByText('No items match.')).toBeVisible();
    await radio(picker, 'Sprints').click();
    await picker.getByRole('checkbox', { name: /Sprint prefill/ }).check();
    await radio(picker, 'Stories').click();
    await picker
      .getByPlaceholder('Search by ID or title')
      .fill(f.story.workItemKey);
    await picker.getByRole('checkbox', { name: /default card/ }).check();
    await button(picker, 'Done').click();
    const chips = dialog.getByRole('button', { name: /^Unlink/ });
    await expect(chips).toHaveCount(2);
    await radio(dialog, 'Avoided').click();
    await radio(dialog, 'Happened').click();
    await expect(radio(dialog, 'Owned')).toBeChecked();
    await dialog.getByLabel('Outcome note').fill('Restored in ten minutes');
    await accessible(page);
    const patch = write('PATCH');
    await button(dialog, 'Save').click();
    expect(new URL((await patch).url()).searchParams.get('tz')).toBe(
      viewerZone,
    );
    await expect(rows).toContainText('Carla Reyes');
    await page.reload();
    await edit.click();
    await expect(chips).toHaveCount(2);
    await expect(radio(dialog, 'Happened')).toBeChecked();
    await expect(dialog.getByLabel('Outcome note')).toHaveValue(
      'Restored in ten minutes',
    );
    await expect(
      dialog
        .getByRole('list', { name: 'History' })
        .getByRole('listitem')
        .nth(1),
    ).toBeVisible();
    await chips.first().click();
    await button(dialog, 'Cancel').click();
    await edit.click();
    await expect(chips).toHaveCount(2);
    await radio(dialog, 'Happened').click();
    await expect(radio(dialog, 'Happened')).not.toBeChecked();
    const cleared = write('PATCH');
    await button(dialog, 'Save').click();
    expect((await cleared).postDataJSON().outcome).toBeNull();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await edit.click();
    await expect(radio(dialog, 'Happened')).not.toBeChecked();
    await button(dialog, 'Delete risk').click();
    await expect(dialog).toContainText('Delete R-01?');
    const remove = write('DELETE');
    await button(dialog, 'Delete risk').click();
    expect(new URL((await remove).url()).search).toBe('');
    await expect(page.getByText('No risks raised yet.')).toBeVisible();
    await raise('Replacement risk');
    await expect(
      button(rows, 'Edit risk R-02: Replacement risk'),
    ).toBeVisible();
  } finally {
    await workItemRequest(
      request,
      'organization/members/' + member.id,
      'DELETE',
    );
  }
});
