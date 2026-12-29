import { test, expect } from '@playwright/test';
import { seedBacklog } from '../support/backlog-browser-fixture';
import { workItemRequest } from '../support/work-items-browser-fixture';
test('Feature layout at all three widths and PI impact', async ({
  page,
  request,
}, info) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(150000);
  const f = await seedBacklog(request, 'Feature visual');
  const scope = { teamId: f.team.id, piId: f.pi.id };
  const goal = 'Offer saved card payments';
  const concern = 'Card verification delay';
  let objectiveId = '',
    ownerId = '',
    riskId = '';
  try {
    const { objective } = await workItemRequest<{ objective: { id: string } }>(
      request,
      'pi-brief/objectives',
      'POST',
      {
        ...scope,
        text: goal,
        commitment: 'committed',
        bvPlanned: 8,
        featureIds: [f.feature.id],
      },
    );
    objectiveId = objective.id;
    const { risk } = await workItemRequest<{ risk: { id: string } }>(
      request,
      'pi-brief/risks',
      'POST',
      {
        ...scope,
        title: concern,
        roamStatus: 'owned',
        links: [{ targetType: 'feature', targetId: f.feature.id }],
      },
    );
    riskId = risk.id;
    await workItemRequest(request, 'work-items/' + f.story.id, 'PATCH', {
      title:
        'Review the saved payment method and verify the order confirmation for returning customers',
    });
    await workItemRequest(
      request,
      'registry/features/' + f.feature.id + '/estimates',
      'POST',
      { value: 4.5, unit: 'weeks', note: 'Discovery' },
    );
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

    await page.goto('/features/' + f.feature.id);
    for (const width of [1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 900 });
      for (const tab of ['Details', 'History']) {
        await page.getByRole('button', { name: tab, exact: true }).click();
        await expect(
          page.getByRole('heading', {
            name: tab === 'Details' ? 'Progress' : 'History',
            exact: true,
          }),
        ).toBeVisible();
        if (tab === 'Details') {
          const linked = page.locator('a[href="/pi-brief"]');
          const objective = linked.filter({ hasText: goal });
          const risk = linked.filter({ hasText: concern });
          await expect(objective).toContainText(/Committed.*8\s*BV/);
          await expect(risk).toContainText(/Owned.*R-01/);
          const top = (await objective.boundingBox())!;
          const bottom = (await risk.boundingBox())!;
          expect(top.x).toBeCloseTo(bottom.x, 0);
          expect(top.y + top.height).toBeLessThan(bottom.y);
          await expect(
            page.getByRole('columnheader', { name: 'Owner' }),
          ).toHaveCSS('white-space', 'nowrap');
          await expect(
            page.getByText('CURRENT', { exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole('cell', { name: '05', exact: true }).first(),
          ).toBeVisible();
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await page.screenshot({
          path: info.outputPath(width + '-' + tab + '.png'),
          fullPage: true,
        });
      }
    }
    // Feature page header and section rules must not reach any work item layout.
    const [location] = await workItemRequest<{ id: string }[]>(
      request,
      'organization/locations',
    );
    const owner = await workItemRequest<{ id: string }>(
      request,
      'organization/members',
      'POST',
      {
        teamId: f.team.id,
        locationId: location!.id,
        fullName: 'Eli Brooks',
        initials: 'EB',
        role: 'Team member',
      },
    );
    ownerId = owner.id;
    await workItemRequest(request, 'work-items/' + f.story.id, 'PATCH', {
      ownerId,
    });
    for (const item of [f.lite, f.defect]) {
      await workItemRequest(request, 'work-items/' + item.id, 'PATCH', {
        featureId: f.feature.id,
      });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    const modal = page.getByRole('dialog', { name: 'Work item details' });
    for (const item of [f.story, f.lite, f.defect]) {
      await page.getByText(item.workItemKey, { exact: true }).click();
      const header = modal.locator('article > header');
      await expect(header).toContainText(item.workItemKey);
      const rows = header.locator(':scope > div');
      const heading = (await rows.first().boundingBox())!;
      const metadata = (await rows.nth(1).boundingBox())!;
      expect(metadata.y).toBeGreaterThan(heading.y + heading.height);
      if (item === f.story) {
        await expect(header.locator('[data-initials="EB"]')).toBeVisible();
        const values = header.locator(
          '[data-variant="header"] > button, div:has(> span:text-is("Flags")) > span:nth-child(2)',
        );
        await expect(values).toHaveCount(6);
        const centers = await values.evaluateAll((elements) =>
          elements.map((element) => {
            const { top, height } = element.getBoundingClientRect();
            return top + height / 2;
          }),
        );
        expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(0.5);
      }
      await expect(modal.locator('section').first()).toHaveCSS(
        'margin-bottom',
        '0px',
      );
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);
    }
    await page.setViewportSize({ width: 768, height: 900 });
    await page.getByRole('button', { name: 'Details', exact: true }).click();
    await page.getByRole('main').getByLabel(/^PI:/).click();
    await page.getByRole('button', { name: 'PI next', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('stay unchanged');
    await expect(page.getByRole('dialog')).toContainText(goal);
    await expect(page.getByRole('dialog')).toContainText(concern);
    await page.screenshot({ path: info.outputPath('impact.png') });
  } finally {
    if (ownerId) {
      await workItemRequest(request, 'work-items/' + f.story.id, 'PATCH', {
        ownerId: null,
      });
      await workItemRequest(
        request,
        'organization/members/' + ownerId,
        'DELETE',
      );
    }
    const confirmed = { confirmed: true, expectedMutationVersion: 1 };
    if (riskId)
      await workItemRequest(
        request,
        'pi-brief/risks/' + riskId,
        'DELETE',
        confirmed,
      );
    if (objectiveId)
      await workItemRequest(
        request,
        'pi-brief/objectives/' + objectiveId,
        'DELETE',
        { ...confirmed, expectedLinkedFeatureIds: [f.feature.id] },
      );
    await f.cleanup(request);
  }
});
