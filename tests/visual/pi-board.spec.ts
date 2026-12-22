import { test, expect } from '@playwright/test';
import { seedBacklog } from '../support/backlog-browser-fixture';
import { workItemRequest } from '../support/work-items-browser-fixture';
import type { TeamPiBoardView } from '@/domain/pi-board';
test('PI board frame, zoom, legend and plan checks', async ({
  page,
  request,
}, info) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(180000);
  const f = await seedBacklog(
    request,
    'Board visual',
    'Waiting for sandbox credentials from the payment provider before testing can resume',
  );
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

  const { project } = await workItemRequest<{ project: { id: string } }>(
    request,
    'registry/projects',
    'POST',
    { trainId: f.train.id, name: 'Zebra', color: '#2F62C8' },
  );
  const { feature } = await workItemRequest<{ feature: { id: string } }>(
    request,
    'registry/features',
    'POST',
    {
      projectId: project.id,
      owningTeamId: f.team.id,
      piId: f.pi.id,
      name: 'Zebra Checkout',
      colorToken: 'sky',
    },
  );
  try {
    await workItemRequest(request, 'pi-board/buffers', 'POST', {
      teamId: f.team.id,
      piId: f.pi.id,
      iterationId: f.future.id,
      holderMemberId: member.id,
      visualLaneKey: f.project.id,
      categoryId: f.bug.id,
      title: 'Bugfix buffer',
      sizeSp: 4,
    });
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
    const snap = async (name: string) =>
      page.screenshot({ path: info.outputPath(name + '.png') });
    for (const width of [1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(card(f.story.workItemKey)).toBeVisible();
      if (width === 1440) {
        const reason = card(f.blocked.workItemKey).locator('aside span');
        await expect(reason).toHaveCSS('-webkit-line-clamp', '2');
        await expect(reason).toHaveCSS('height', '28px');
        expect(
          await reason.evaluate(
            (node) => node.scrollHeight > node.clientHeight,
          ),
        ).toBe(true);
      }
      expect(
        await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ]),
      ).toEqual([width, 900]);
      const header = page
        .getByText('Sprint ended', { exact: true })
        .locator('xpath=ancestor::section[1]');
      await expect(header).toHaveCSS('height', '58px');
      await expect(
        page
          .locator('[data-pi-board-viewport] b')
          .getByText(f.project.name)
          .first()
          .or(page.getByText(f.project.name, { exact: true }))
          .first()
          .locator('..'),
      ).toHaveCSS('width', '44px');
      await expect(page.getByText('Bugfix buffer')).toBeVisible();
      await snap(width + '-full');
      await page.getByRole('button', { name: 'Fit', exact: true }).click();
      await expect(page.locator('[data-compact=true]')).toBeVisible();
      const now = page.getByText('NOW', { exact: true });
      const name = now.locator('..').locator('strong');
      const titleBox = (await name.boundingBox())!;
      const badgeBox = (await now.boundingBox())!;
      expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(badgeBox.x);
      expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(
        (await page
          .getByRole('button', { name: 'Zoom to Sprint Sprint prefill' })
          .boundingBox())!.x,
      );
      await snap(width + '-fit');
      await page.getByRole('button', { name: /^\d+%$/ }).click();
    }
    await page.setViewportSize({ width: 2160, height: 900 });
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect(page.getByRole('button', { name: '75%' })).toBeVisible();
    await expect
      .poll(() =>
        page
          .getByRole('button', { name: /Zoom to Sprint/ })
          .last()
          .evaluate((el) =>
            Math.abs(
              el.parentElement!.getBoundingClientRect().right -
                el.closest('[aria-busy]')!.getBoundingClientRect().right,
            ),
          ),
      )
      .toBeLessThan(2);
    await snap('wide-75');
    await page.getByRole('button', { name: '75%' }).click();
    await page.setViewportSize({ width: 1440, height: 900 });
    const board = await read();
    const story = board.workItems.find((c) => c.id === f.story.id)!;
    const target = page.getByText('Zebra', { exact: true });
    const y = (await target.boundingBox())!;
    async function preview(
      locator: import('@playwright/test').Locator,
      dx: number,
      dy: number,
    ) {
      const box = (await locator.boundingBox())!;
      const x = box.x + 25;
      await page.mouse.move(x, box.y + 12);
      await page.mouse.down();
      await page.mouse.move(x + dx, box.y + 12 + dy, { steps: 15 });
    }
    const item = card(f.story.workItemKey);
    for (const [state, x] of [
      ['move', 580],
      ['stretch', 414],
      ['blocked', story.placement.xPx],
    ] as const) {
      const rect = (await item.boundingBox())!;
      await preview(
        item,
        x - story.placement.xPx,
        state === 'blocked' ? y.y + y.height / 2 - rect.y - 63 : 0,
      );
      if (state === 'blocked')
        await expect(
          page.getByText(/must stay in their Project/),
        ).toBeVisible();
      await snap(state);
      await page.mouse.up();
      if (state !== 'blocked')
        await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    const buffer = page.getByText('Bugfix buffer').locator('..');
    await buffer.scrollIntoViewIfNeeded();
    const box = (await buffer.boundingBox())!;
    await preview(buffer, 0, y.y + y.height / 2 - box.y - 63);
    await page.mouse.up();
    await expect
      .poll(async () => (await read()).buffers[0]?.placement.visualLaneKey)
      .toBe(project.id);
    await page.getByRole('button', { name: 'Legend' }).click();
    await expect(page.getByText('Categories', { exact: true })).toBeVisible();
    await snap('legend');
    await page.keyboard.press('Escape');
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.getByRole('button', { name: /Plan checks/ }).click();
      const checks = page.getByRole('dialog');
      await expect(checks).toHaveCSS('width', '600px');
      await expect(checks).toHaveCSS('padding', '22px 24px');
      await snap(width === 1440 ? 'checks' : width + '-checks');
      await checks.getByRole('button', { name: 'Close plan checks' }).click();
    }
    await page.getByRole('button', { name: 'Filters' }).click();
    await page.getByRole('button', { name: /^Highlight None/ }).click();
    await snap('highlight-options');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^View Stories/ }).click();
    await snap('view-options');
    await page.getByRole('button', { name: /^Features One card/ }).click();
    await expect(
      page.getByRole('link', { name: new RegExp(f.feature.name) }),
    ).toBeVisible();
    await snap('features');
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
    await workItemRequest(request, 'registry/features/' + feature.id, 'DELETE');
    await workItemRequest(request, 'registry/projects/' + project.id, 'DELETE');
    await f.cleanup(request);
  }
});
