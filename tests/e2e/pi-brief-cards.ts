import { test, expect, type Page } from '@playwright/test';
import type { TeamPiCapacityView } from '@/domain/capacity/types';
import type { PiBriefView } from '@/domain/pi-brief';
import { accessible } from './pi-brief-axe';
import {
  seedBacklog,
  type BacklogFixture,
} from '../support/backlog-browser-fixture';
import { workItemRequest as api } from '../support/work-items-browser-fixture';

async function select(page: Page, f: BacklogFixture) {
  await page.addInitScript(
    (context) => {
      sessionStorage.setItem('azusa:launch-handled', '1');
      localStorage.setItem('azusa:active-context:v1', JSON.stringify(context));
    },
    { teamId: f.team.id, piId: f.pi.id, trainId: f.train.id, explicit: true },
  );
}
export function cardJourneys() {
  test('Brief capacity matches the live plan and the Capacity planner', async ({
    page,
    request,
  }) => {
    test.setTimeout(120000);
    const f = await seedBacklog(request, 'Brief capacity');
    const [location] = await api<{ id: string }[]>(
      request,
      'organization/locations',
    );
    const member = await api<{ id: string }>(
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
    try {
      await api(request, 'capacity/team-settings', 'PATCH', {
        teamId: f.team.id,
        seedNormalizedVelocity: 5,
      });
      await select(page, f);
      await page.goto('/pi-brief');
      const card = page.locator('section[aria-labelledby="brief-capacity"]');
      const { kpi, iterations } = await api<TeamPiCapacityView>(
        request,
        'capacity?' + new URLSearchParams({ teamId: f.team.id, piId: f.pi.id }),
      );
      expect(kpi.piForecastSpDisplay).toBeGreaterThan(0);
      const numbers = async (cells: string) =>
        (await card.locator(cells).allTextContents()).map(parseFloat);
      const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
      // The seven items in Sprints. The planner leaves out work without a Sprint.
      const planned = 38;
      expect(kpi.plannedSp).toBe(planned);
      await expect(card.locator('tfoot td')).toHaveText([
        String(planned),
        String(kpi.piForecastSpDisplay),
      ]);
      expect(sum(await numbers('tbody td:nth-child(2) b'))).toBe(planned);
      await accessible(page);

      await card.getByRole('button', { name: 'Raw', exact: true }).click();
      const [used] = await numbers('svg text:has-text("%")');
      expect(used).toBeGreaterThan(0);
      // Each share is rounded to one decimal, so allow for that.
      expect(
        Math.abs(sum(await numbers('tbody td:nth-child(2)')) - used!),
      ).toBeLessThan(0.5);
      await accessible(page);

      await card.getByRole('button', { name: 'Sprints', exact: true }).click();
      for (const [label, term] of [
        ['Forecast', 'forecast-sp'],
        ['Load', 'load'],
      ] as const) {
        await card.getByRole('button', { name: label, exact: true }).focus();
        await expect(page.locator(`a[href="/glossary#${term}"]`)).toBeVisible();
        await page.keyboard.press('Escape');
      }
      expect(await numbers('tbody td:nth-child(2)')).toEqual(
        iterations.map((row) => Number(row.teamDevDaysDisplay.toFixed(1))),
      );
      expect(await numbers('tbody td:nth-child(3)')).toEqual(
        iterations.map((row) => row.forecastSpDisplay),
      );
      await expect(
        card.locator('tbody i[data-hatched]').first(),
      ).toBeAttached();
      await accessible(page);
    } finally {
      await api(request, 'organization/members/' + member.id, 'DELETE');
      await f.cleanup(request);
    }
  });

  test('Brief feature spans and capacity breakdowns', async ({
    page,
    request,
  }) => {
    test.setTimeout(90000);
    const f = await seedBacklog(request, 'Brief spans');
    let extra: string | undefined;
    try {
      await select(page, f);
      extra = (
        await api<{ feature: { id: string } }>(
          request,
          'registry/features',
          'POST',
          {
            projectId: f.project.id,
            owningTeamId: f.team.id,
            piId: f.pi.id,
            name: 'Unscheduled feature',
            colorToken: 'sky',
          },
        )
      ).feature.id;
      await page.goto('/pi-brief');
      const features = page.getByRole('list', {
        name: 'Features',
        exact: true,
      });
      const unscheduled = features.getByRole('link', {
        name: /Unscheduled feature/,
      });
      await unscheduled.focus();
      await expect(unscheduled.locator('[popover]')).toContainText(
        'Not scheduled',
      );
      await expect(unscheduled.locator('[popover]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(unscheduled.locator('[popover]')).toBeHidden();
      await expect(
        features
          .getByRole('link', { name: /Unscheduled feature/ })
          .locator('[aria-label="Not scheduled"] i[data-filled]'),
      ).toHaveCount(0);
      await expect(
        features
          .getByRole('link', { name: /Unscheduled feature/ })
          .locator('[aria-label="Not scheduled"] i'),
      ).toHaveCount(4);
      const card = page.locator('section[aria-labelledby="brief-capacity"]');
      await card.getByRole('button', { name: 'Raw' }).click();
      await expect(
        card.getByRole('img', { name: /Available capacity gauge/ }),
      ).toHaveAttribute('data-band', 'none');
      await card.getByRole('button', { name: 'Sprints' }).click();
      await expect(card.locator('tbody span[data-band="none"]')).toHaveCount(4);
      await expect(card.locator('tbody b[data-band="none"]')).toHaveText([
        '—',
        '—',
        '—',
        '—',
      ]);
      await expect(
        card.locator('tbody tr').first().locator('td').last(),
      ).toContainText('—');
      // Freeze an allocation with archived work and an overloaded Sprint on the same plan.
      await page.route('**/api/pi-brief?*', async (route) => {
        const response = await route.fetch();
        const data: PiBriefView = await response.json();
        const { development, raw, sprints } = data.capacity;
        Object.assign(development, {
          plannedSp: 21,
          forecastSp: 23,
          utilizationPct: (100 * 21) / 23,
          band: 'green',
          categories: [
            {
              categoryId: 'active',
              name: 'Delivery',
              plannedSp: 18,
              budgetSp: 23,
              color: '#335577',
            },
            {
              categoryId: 'old',
              name: 'Retired',
              plannedSp: 3,
              budgetSp: null,
              isArchived: true,
              color: '#775533',
            },
          ],
        });
        Object.assign(raw, {
          mode: 'planned_utilization',
          label: 'Raw capacity',
          grossFteDays: 12.5,
          utilizationPct: 80,
        });
        Object.assign(sprints.rows[0]!, {
          committedSp: 9,
          bufferSp: 2,
          nonStretchSp: 11,
          stretchSp: 3,
          plannedSp: 14,
          forecastSpDisplay: 10,
          loadPct: 140,
          band: 'red',
        });
        await route.fulfill({ response, json: data });
      });
      await page.reload();
      await expect(
        card.getByRole('img', { name: /91.3 percent planned/ }),
      ).toBeVisible();
      const table = card.getByRole('table');
      await expect(
        table.getByRole('row').filter({ hasText: 'Retired' }),
      ).toContainText('Archived');
      const planned = await table
        .locator('tbody tr td:first-of-type b')
        .allTextContents();
      expect(planned.map(Number).reduce((a, b) => a + b, 0)).toBe(21);
      await expect(
        table.getByRole('row').filter({ hasText: 'Total' }),
      ).toContainText('21');
      await card.getByRole('button', { name: 'Raw' }).click();
      await expect(
        card.getByRole('img', { name: /12.5 member days: 80.0 percent/ }),
      ).toBeVisible();
      await card.getByRole('button', { name: 'Sprints' }).click();
      const breakdown = card.getByRole('img', {
        name: /Committed 9 SP, Buffer 2 SP, Stretch 3 SP, Total Planned 14 SP, Forecast 10 SP, Load 140%/,
      });
      await breakdown.focus();
      const tip = breakdown.locator('[popover]');
      await expect(tip).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(tip).toBeHidden();
      await expect(breakdown).toBeFocused();
      await expect(breakdown.locator('i[data-hatched]')).toBeVisible();
      await expect(breakdown.locator('i:not([data-hatched])')).toBeVisible();
      await features.getByRole('link', { name: /Checkout/ }).click();
      await expect(page).toHaveURL(
        new RegExp('/features/' + f.feature.id + '$'),
      );
    } finally {
      if (extra) await api(request, 'registry/features/' + extra, 'DELETE');
      await f.cleanup(request);
    }
  });

  test('Brief shows both directions, date and sprint precedence and reuses scoped outside needs', async ({
    page,
    request,
  }) => {
    test.setTimeout(90000);
    const f = await seedBacklog(request, 'Brief needs');
    try {
      await select(page, f);
      const create = async (title: string, extra: object = {}) =>
        (
          await api<{ externalDependency: { id: string } }>(
            request,
            'external-dependencies',
            'POST',
            {
              trainId: f.train.id,
              provider: 'Bank',
              title,
              workItemIds: [f.story.id],
              expectedDate: f.day(16),
              landingSprintId: f.future.id,
              ...extra,
            },
          )
        ).externalDependency;
      await create('Later sprint');
      await create('Past date', {
        expectedDate: f.day(-8),
        landingSprintId: f.ended.id,
      });
      await create('Both late', { expectedDate: f.day(-8) });
      const arrived = await create('Received');
      await api(request, 'external-dependencies/' + arrived.id, 'PATCH', {
        status: 'arrived',
        expectedMutationVersion: 1,
      });
      await create('Outgoing', { direction: 'successor' });
      const reuse = await create('Available contract', {
        workItemIds: [],
        landingSprintId: null,
      });
      const partner = await api<{ id: string }>(request, 'work-items', 'POST', {
        teamId: f.adjacent.id,
        projectId: f.project.id,
        categoryId: f.full.id,
        title: 'Other team delivery',
      });
      await api(
        request,
        'work-items/' + partner.id + '/close',
        'POST',
        { force: true },
        200,
      );
      await api(request, 'dependencies', 'POST', {
        fromWorkItemId: partner.id,
        toWorkItemId: f.story.id,
        name: 'Finished delivery',
      });
      await page.goto('/pi-brief');
      const card = page.locator(
        'section[aria-labelledby="brief-dependencies"]',
      );
      const row = (title: string) =>
        card.getByRole('row').filter({ hasText: title });
      const done = row('Finished delivery').getByRole('img', {
        name: 'Done. The predecessor is already done',
      });
      await done.focus();
      await expect(done.locator('[popover]')).toBeVisible();
      await expect(row('Outgoing')).toContainText('Out');
      await expect(row('Later sprint')).toContainText('In');
      const later = row('Later sprint').getByRole('note');
      await expect(later).toHaveAccessibleName(
        /^Late · Sprint upcoming\. Expected .*after required Sprint/,
      );
      await later.focus();
      const tip = later.locator('[popover]');
      await expect(tip).toBeInViewport({ ratio: 1 });
      await expect(tip).toContainText(/Expected .*after required Sprint/);
      await page.keyboard.press('Escape');
      await expect(tip).toBeHidden();
      await expect(later).toBeFocused();
      await later.blur();
      await later.focus();
      await later.hover();
      await page.mouse.move(0, 0);
      await expect(tip).toBeVisible();
      const direction = row('Later sprint').getByRole('img', {
        name: 'Incoming: we depend on Bank (outside Azusa)',
      });
      await direction.focus();
      await expect(direction.locator('[popover]')).toBeVisible();
      const past = row('Past date').getByRole('note');
      await expect(past).toHaveAccessibleName(/^Late · (?!Sprint)/);
      await past.hover();
      await expect(past.locator('[popover]')).toBeVisible();
      await expect(past.locator('[popover]')).toContainText(
        /overdue.*Required Sprint/,
      );
      await page.keyboard.press('Escape');
      await expect(past.locator('[popover]')).toBeHidden();
      await expect(row('Both late').getByRole('note')).toHaveAccessibleName(
        /overdue.*after required Sprint/,
      );
      await expect(row('Received').getByRole('note')).toHaveAccessibleName(
        /^Arrived\./,
      );
      await row('Later sprint')
        .getByRole('button', { name: 'Later sprint' })
        .click();
      await page
        .getByRole('dialog', { name: /Edit dependency/ })
        .getByRole('button', { name: 'Cancel' })
        .click();
      await row('Later sprint')
        .getByRole('button', { name: f.story.workItemKey })
        .click();
      const details = page.getByRole('dialog', { name: 'Work item details' });
      await expect(details.locator('article > header')).toHaveCSS(
        'display',
        'grid',
      );
      await page.keyboard.press('Escape');
      await card.getByRole('button', { name: '+ Dependency' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add dependency' });
      await dialog
        .getByRole('searchbox', { name: 'Search outside needs' })
        .fill('Available contract');
      await dialog.getByRole('option', { name: /Available contract/ }).click();
      await dialog
        .getByRole('searchbox', { name: /Search successor/ })
        .fill(f.story.workItemKey);
      await dialog
        .getByRole('option', {
          name: new RegExp('^' + f.story.workItemKey + '\\b'),
        })
        .click();
      const link = page.waitForRequest(
        (r) =>
          r.url().endsWith('/' + reuse.id + '/links') && r.method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Add dependency' }).click();
      expect((await link).postDataJSON()).toMatchObject({
        briefContext: { teamId: f.team.id, piId: f.pi.id },
      });
      await expect(row('Available contract')).toBeVisible();
    } finally {
      const records = await api<{
        externalDependencies: {
          id: string;
          mutationVersion: number;
          linkedWorkItems: { id: string }[];
        }[];
      }>(request, 'external-dependencies?trainId=' + f.train.id);
      for (const r of records.externalDependencies)
        await api(request, 'external-dependencies/' + r.id, 'DELETE', {
          confirmed: true,
          expectedMutationVersion: r.mutationVersion,
          expectedLinkedWorkItemIds: r.linkedWorkItems.map((i) => i.id),
          expectedLinkedRiskIds: [],
        });
      await f.cleanup(request);
    }
  });
}
