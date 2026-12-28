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
    await page.getByRole('button', { name: 'Details', exact: true }).click();
    await page.getByRole('main').getByLabel(/^PI:/).click();
    await page.getByRole('button', { name: 'PI next', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('stay unchanged');
    await expect(page.getByRole('dialog')).toContainText(goal);
    await expect(page.getByRole('dialog')).toContainText(concern);
    await page.screenshot({ path: info.outputPath('impact.png') });
  } finally {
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
