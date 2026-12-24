import { expect, test, type Locator } from '@playwright/test';
import {
  seedWorkItems,
  startCreation,
  workItemAction,
  type WorkItemsBrowserFixture,
} from '../support/work-items-browser-fixture';

let fixture: WorkItemsBrowserFixture;
test.beforeAll(async ({ request }) => {
  fixture = await seedWorkItems(request, 'Visual');
});
test.afterAll(async ({ request }) => {
  await fixture?.cleanup(request);
});

test('F007 boards 5w, 5w-m, 5w.1, 5.1, 7 and 7.7 fit the supported widths', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  // Pin the shell context so ARTs created by parallel e2e fixtures are never picked.
  await page.addInitScript(
    (f) => {
      sessionStorage.setItem('azusa:launch-handled', '1');
      localStorage.setItem(
        'azusa:active-context:v1',
        JSON.stringify({ ...f, explicit: true }),
      );
    },
    {
      teamId: fixture.team.id,
      piId: fixture.pi.id,
      trainId: fixture.train.id,
    },
  );
  async function shot(name: string, width: number, dialog?: Locator) {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (dialog) {
      await expect(dialog).toBeVisible();
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      expect(box!.y + box!.height).toBeLessThanOrEqual(
        page.viewportSize()!.height + 1,
      );
    }
    await page.screenshot({
      path: info.outputPath(`${name}-${width}.png`),
      animations: 'disabled',
      fullPage: !dialog,
    });
  }
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 920 });
    for (const [name, item] of [
      ['full', fixture.story],
      ['light', fixture.lite],
      ['bug', fixture.defect],
    ] as const) {
      await page.goto(`/work-items/${item.id}`);
      await expect(
        page.getByRole('heading', { name: item.title, exact: true }),
      ).toBeVisible({ timeout: 20_000 });
      const body = await page
        .getByRole('complementary', { name: 'Planning and status' })
        .boundingBox();
      const main = await page
        .getByRole('heading', {
          name:
            name === 'full'
              ? 'User story'
              : name === 'bug'
                ? 'Environment'
                : 'Description',
        })
        .first()
        .boundingBox();
      expect(body).not.toBeNull();
      expect(main).not.toBeNull();
      if (width === 768) expect(body!.y).toBeGreaterThan(main!.y);
      else expect(body!.x).toBeGreaterThan(main!.x);
      expect(await page.locator('select').count()).toBe(0);
      await shot(name, width);
      if (name === 'full') {
        const checklist = page.getByRole('region', { name: 'Checklists' });
        const tab = checklist.getByRole('tab', { selected: true });
        const icon = checklist
          .getByRole('button', { name: 'Acceptance criteria', exact: true })
          .locator('svg');
        const center = async (el: Locator) =>
          el.evaluate((node) => {
            const r = node.getBoundingClientRect();
            return r.y + r.height / 2;
          });
        expect(
          Math.abs(
            (await center(icon)) - (await center(tab.locator('span').first())),
          ),
        ).toBeLessThanOrEqual(2);
        await checklist.getByRole('button', { name: 'Add item' }).click();
        await expect(checklist.getByPlaceholder('Add an item')).toBeFocused();
        await expect(
          checklist.getByRole('button', { name: 'Add', exact: true }),
        ).toBeDisabled();
        await shot('checklist-add', width);
        await page.keyboard.press('Escape');
      }
      if (name === 'full' && width === 1440) {
        await page.getByLabel('Work item actions', { exact: true }).click();
        await shot('actions', width);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Tag', exact: true }).click();
        await shot('tag-entry', width);
        await page.getByRole('button', { name: 'Cancel tag' }).click();
      }
    }
    await page.goto(`/work-items?projectId=${fixture.project.id}`);
    await page
      .getByRole('button', {
        name: new RegExp(fixture.story.workItemKey + ':'),
      })
      .click();
    const modal = page.getByRole('dialog', { name: 'Work item details' });
    await expect(
      modal.getByRole('heading', { name: fixture.story.title, exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await shot('detail-modal', width, modal);
    await modal
      .getByRole('button', { name: 'Close story', exact: true })
      .click();
    const advisory = page.getByRole('dialog', { name: 'Close story?' });
    await expect(
      advisory.getByText('The saved card is preselected'),
    ).toBeVisible();
    await shot('close-advisory', width, advisory);
    await advisory.getByRole('button', { name: 'Cancel' }).click();
    for (const [action, title] of [
      ['Remove', 'Remove work item?'],
      ['Delete', 'Delete work item?'],
      ['Change type', 'Change to a bug?'],
      ['Move to team', 'Move to another team'],
      ['Duplicate', 'Duplicate work item'],
    ] as const) {
      await workItemAction(modal, action);
      const prompt = page.getByRole('dialog', { name: title, exact: true });
      if (action === 'Change type')
        await expect(
          prompt.getByRole('button', { name: 'Change to bug', exact: true }),
        ).toBeEnabled();
      if (action === 'Move to team')
        await expect(
          prompt.getByRole('button', { name: /^Team:/ }),
        ).toBeEnabled();
      await shot(
        `dialog-${action.replace(/[^a-z]+/gi, '-').toLowerCase()}`,
        width,
        prompt,
      );
      await prompt.getByRole('button', { name: 'Cancel' }).click();
    }
    await modal
      .getByRole('button', { name: 'Close work item', exact: true })
      .click();
    for (const [label, name] of [
      ['Feature development', 'full'],
      ['Enabler', 'light'],
      ['SW maintenance', 'bug'],
    ] as const) {
      await page
        .getByRole('button', { name: 'Work item', exact: true })
        .click();
      const step = page.getByRole('dialog', {
        name: 'New work item',
        exact: true,
      });
      await expect(
        step.getByRole('radio', { name: /Feature development/ }),
      ).toBeVisible();
      await expect(step.getByRole('radio', { name: /Overhead/ })).toHaveCount(
        0,
      );
      if (name === 'full') await shot('create-category', width, step);
      const draft = await startCreation(page, fixture, label);
      await shot(`create-${name}`, width, draft);
      if (name === 'full') {
        await draft
          .getByRole('button', { name: 'Create', exact: true })
          .click();
        await expect(draft.getByRole('alert')).toContainText('Enter a title');
        await shot('create-validation', width, draft);
      }
      await draft.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
    await page.goto('/settings/team/work-item-templates');
    const settingTeam = page
      .getByRole('button', { name: /^Team: .*Switch Team/ })
      .last();
    await settingTeam.click();
    await page
      .getByRole('menuitemradio', {
        name: fixture.prefix + ' Team',
        exact: true,
      })
      .click();
    await expect(
      page.getByText('Code reviewed', { exact: true }),
    ).toBeVisible();
    await shot('settings-templates', width);
    await page.goto('/settings/app/tags');
    await expect(
      page.getByRole('rowheader', {
        name: `${fixture.tags}-checkout`,
        exact: true,
      }),
    ).toBeVisible();
    await shot('settings-tags', width);
    await page.getByRole('button', { name: 'Tag', exact: true }).click();
    await shot(
      'tags-new',
      width,
      page.getByRole('dialog', { name: 'New tag' }),
    );
    await page
      .getByRole('dialog', { name: 'New tag' })
      .getByRole('button', { name: 'Cancel' })
      .click();
    for (const action of [
      'Rename',
      'Merge into another tag',
      'Delete',
    ] as const) {
      await page
        .getByLabel(`Actions for ${fixture.tags}-legacy`, { exact: true })
        .click();
      await page.getByRole('button', { name: action, exact: true }).click();
      const prompt = page.getByRole('dialog');
      await shot(`tag-${action.split(' ')[0]!.toLowerCase()}`, width, prompt);
      await prompt.getByRole('button', { name: 'Cancel' }).click();
    }
  }
});
