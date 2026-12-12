import { expect, test, type Locator } from '@playwright/test';
import {
  openRegistry,
  registryPost,
  seedRegistry,
} from '../support/registry-browser-fixture';

let fixture: Awaited<ReturnType<typeof seedRegistry>>;
test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000);
  fixture = await seedRegistry(request, 'Geometry');
  const base = { trainId: fixture.artId };
  const { project } = await registryPost(request, 'projects', {
    ...base,
    name: 'Checkout Revamp',
    description: 'Replace the legacy checkout with a faster one-page flow.',
    color: '#4A7FD4',
  });
  const { project: other } = await registryPost(request, 'projects', {
    ...base,
    name: 'Platform Hygiene',
    color: '#6E9A2E',
  });
  const feature = {
    projectId: project.id,
    owningTeamId: fixture.teamId,
    piId: fixture.piId,
    targetDate: '2027-03-26',
    colorToken: 'sand',
  };
  await registryPost(request, 'features', {
    ...feature,
    name: 'One-page checkout',
    featureKey: 'PAY-100',
    description:
      'Create a single-page checkout that captures contact, delivery and payment.',
    initialEstimate: {
      value: 4.5,
      unit: 'weeks',
      note: 'Fraud checks added after review',
    },
  });
  await registryPost(request, 'features', {
    ...feature,
    owningTeamId: fixture.otherTeamId,
    name: 'Wallet pay',
    colorToken: 'lilac',
  });
  await registryPost(request, 'features', {
    ...feature,
    projectId: other.id,
    name: 'Refresh dashboard dependencies',
    colorToken: 'moss',
  });
});
test.afterAll(async ({ request }) => {
  test.setTimeout(90_000);
  await fixture?.dispose(request);
});

async function width(locator: Locator) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds!.width;
}
for (const viewport of [1440, 1024, 768])
  test(`registry geometry matches Board 4f at ${viewport}px`, async ({
    page,
  }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: viewport, height: 900 });
    await openRegistry(page, fixture);
    await expect(
      page.getByRole('heading', { name: 'All features' }),
    ).toBeVisible();
    const projects = page.getByRole('region', {
      name: 'Projects',
      exact: true,
    });
    const table = page.getByRole('table');
    const key = table.getByText('PAY-100', { exact: true });
    expect(
      await key.evaluate((element) => ({
        whiteSpace: getComputedStyle(element).whiteSpace,
        fits: element.scrollWidth <= element.clientWidth,
      })),
    ).toEqual({ whiteSpace: 'nowrap', fits: true });
    const rightEdge = (locator: Locator) =>
      locator.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect().right;
      });
    const heading = table.getByRole('columnheader', {
      name: 'High-Level Estimate',
    });
    const amount = table.getByRole('cell', { name: '4.5 weeks' });
    expect(
      Math.abs((await rightEdge(heading)) - (await rightEdge(amount))),
    ).toBeLessThanOrEqual(1);
    await expect(
      page.getByRole('heading', { name: 'Projects & features' }),
    ).toBeVisible();
    if (viewport > 900)
      expect(await width(projects)).toBe(viewport > 1180 ? 300 : 248);
    else {
      await expect(projects).toBeHidden();
      await expect(page.getByLabel('Project All')).toBeVisible();
      await expect(
        table.getByRole('columnheader', { name: 'Target' }),
      ).toHaveCount(0);
    }
    await expect(
      table.getByRole('columnheader', { name: 'Project', exact: true }),
    ).toHaveCount(viewport > 1180 ? 1 : 0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport);
    await page.screenshot({ path: info.outputPath('registry-all.png') });
    if (viewport > 900)
      await projects.getByRole('button', { name: /Checkout Revamp/ }).click();
    else {
      await page.getByLabel('Project All').click();
      await page
        .getByRole('button', { name: 'Checkout Revamp', exact: true })
        .click();
    }
    await expect(
      page.getByRole('heading', { name: 'Checkout Revamp' }),
    ).toBeVisible();
    await expect(
      table.getByRole('columnheader', { name: 'Project', exact: true }),
    ).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('registry-project.png') });
  });

test('registry dialogs match Board 4f.1 width and feedback geometry', async ({
  page,
}, info) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRegistry(page, fixture);
  const showNew = async (name: string) => {
    await page.getByLabel('New', { exact: true }).click();
    await page
      .getByRole('button', { name: `New ${name}`, exact: true })
      .click();
  };
  await showNew('project');
  let dialog = page.getByRole('dialog', { name: 'New project' });
  expect(await width(dialog)).toBe(460);
  await page.screenshot({ path: info.outputPath('new-project.png') });
  await dialog
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('Checkout Revamp');
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await expect(dialog.getByRole('alert')).toHaveCSS(
    'background-color',
    'rgb(253, 236, 234)',
  );
  await page.screenshot({ path: info.outputPath('project-error.png') });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await showNew('feature');
  dialog = page.getByRole('dialog', { name: 'New feature' });
  expect(await width(dialog)).toBe(540);
  const sky = dialog.getByRole('radio', { name: 'Sky', exact: true });
  await expect(sky).toHaveAttribute('aria-checked', 'true');
  await expect(sky).toBeEmpty();
  await expect(sky).toHaveCSS(
    'box-shadow',
    'rgb(255, 255, 255) 0px 0px 0px 2px, rgb(26, 27, 34) 0px 0px 0px 4px',
  );
  await page.screenshot({ path: info.outputPath('new-feature.png') });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page
    .getByRole('button', { name: 'One-page checkout', exact: true })
    .click();
  dialog = page.getByRole('dialog', { name: 'Feature details' });
  expect(await width(dialog)).toBe(960);
  await expect(
    dialog.getByRole('heading', { name: 'Estimate History' }),
  ).toBeVisible();
  const detailsRows = dialog
    .getByRole('region', { name: 'Details' })
    .locator('dl > div');
  expect(
    await detailsRows.evaluateAll((rows) =>
      rows.every((row) => {
        const label = row.querySelector('dt')!.getBoundingClientRect();
        const value = row.querySelector('dd')!.getBoundingClientRect();
        return label.top === value.top && label.height === value.height;
      }),
    ),
  ).toBe(true);
  await expect(
    dialog.getByLabel('Target date: Mar 26, 2027', { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath('feature-detail.png') });
  for (const viewport of [1024, 768]) {
    await page.setViewportSize({ width: viewport, height: 900 });
    expect(await width(dialog)).toBe(Math.min(960, viewport - 36));
    expect(
      await dialog.evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(await width(dialog));
    await page.screenshot({
      path: info.outputPath(`feature-detail-${viewport}.png`),
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await dialog.getByRole('button', { name: '+ Add revision' }).click();
  const estimate = page.getByRole('dialog', { name: /Add estimate revision/ });
  expect(await width(estimate)).toBe(460);
  const value = (await estimate
    .getByRole('spinbutton', { name: 'Estimate value' })
    .boundingBox())!;
  const units = (await estimate
    .getByRole('radiogroup', { name: 'Estimate unit' })
    .boundingBox())!;
  expect(units.x - (value.x + value.width)).toBeCloseTo(12);
  await page.screenshot({ path: info.outputPath('add-revision.png') });
  await estimate.getByRole('button', { name: 'Cancel' }).click();
  await dialog.getByRole('button', { name: 'Edit Revision 1' }).click();
  const edit = page.getByRole('dialog', { name: /Edit Revision 1/ });
  expect(await width(edit)).toBe(460);
  await page.screenshot({ path: info.outputPath('edit-revision.png') });
  await edit.getByRole('button', { name: 'Cancel' }).click();
  const title = dialog.getByRole('textbox', { name: 'Feature title' });
  await title.fill('One-page checkout v2');
  await title.press('Enter');
  const toast = dialog
    .getByRole('status')
    .filter({ hasText: 'One-page checkout v2 saved' });
  await expect(toast).toHaveCSS('height', '44px');
  await expect(toast).toHaveCSS('border-radius', '12px');
  await page.screenshot({ path: info.outputPath('registry-toast.png') });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page
    .getByRole('region', { name: 'Projects', exact: true })
    .getByLabel('Actions for Checkout Revamp')
    .click();
  await page
    .getByRole('button', { name: 'Delete project', exact: true })
    .click();
  dialog = page.getByRole('dialog', {
    name: 'Checkout Revamp still has features',
  });
  expect(await width(dialog)).toBe(460);
  await page.screenshot({ path: info.outputPath('move-features.png') });
});
