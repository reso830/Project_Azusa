import { test, expect, type Locator } from '@playwright/test';
import type { PiBriefView } from '@/domain/pi-brief';
import { seedBacklog } from '../support/backlog-browser-fixture';
import { workItemRequest } from '../support/work-items-browser-fixture';

const widths = [1440, 1024, 768];

async function checkCards(cards: Locator, width: number) {
  await expect(cards).toHaveCount(6);
  const boxes = await cards.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return {
        left,
        right,
        top,
        bottom,
        overflow: node.scrollWidth - node.clientWidth,
      };
    }),
  );
  for (const [i, box] of boxes.entries()) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(width);
    expect(box.overflow).toBe(0);
    if (!i) continue;
    const prev = boxes[i - 1]!;
    if (width === 1440 && i % 2) {
      expect(box.top).toBe(prev.top);
      expect(box.bottom).toBe(prev.bottom);
      expect(box.left - prev.right).toBe(16);
    } else {
      expect(box.top).toBeGreaterThan(prev.bottom);
      expect(box.left).toBe(boxes[0]!.left);
      if (width !== 1440) expect(box.right).toBe(boxes[0]!.right);
    }
  }
}

async function contrast(chips: Locator) {
  await expect(chips).toHaveCount(5);
  const ratios = await chips.evaluateAll((nodes) => {
    function luminance(rgb: string) {
      return rgb.match(/\d+/g)!.reduce((sum, n, i) => {
        const c = Number(n) / 255;
        return (
          sum +
          [0.2126, 0.7152, 0.0722][i]! *
            (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
        );
      }, 0);
    }
    return nodes.map((node) => {
      const { color, backgroundColor } = getComputedStyle(node);
      const a = luminance(color),
        b = luminance(backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
  });
  for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
}

// Freeze the chart, calendar labels and capacity on the seeded Team's read
// model. Vote records are append-only, so this leaves no permanent test votes.
function populate(
  view: PiBriefView,
  story: { id: string; workItemKey: string; title: string },
) {
  const feature = view.features.items[0]!;
  const time = '2027-01-04T03:00:00Z';
  view.objectives = {
    committedBvTotal: 8,
    uncommittedBvTotal: 4,
    items: [
      {
        id: '1',
        text: 'Offer saved card payments',
        bvPlanned: 8,
        commitment: 'committed',
        features: [feature],
        sortOrder: 1,
        mutationVersion: 1,
      },
      {
        id: '2',
        text: 'Reduce retry failures',
        bvPlanned: 4,
        commitment: 'uncommitted',
        features: [],
        sortOrder: 2,
        mutationVersion: 1,
      },
    ],
  };
  view.confidenceVote = {
    current: {
      id: '1',
      counts: { 1: 0, 2: 0, 3: 2, 4: 5, 5: 1 },
      recordedAt: time,
      voteCount: 8,
      average: 3.9,
    },
    historyCount: 0,
    comments: [
      'Unresolved integration risk',
      'One vendor still unconfirmed',
      'The schedule is tight',
      'Comfortable with the plan',
      'Ready to go',
    ].map((text, i) => ({
      text,
      id: String(i),
      score: i + 1,
      createdAt: time,
    })),
  };
  // Board 4's five categories and four development Sprints plus IP.
  const categories = [
    ['Feature Development', '#3e9a5b', 130, 148],
    ['Bugs', '#d9443a', 40, 40],
    ['Enablers', '#e07f24', 31, 37],
    ['Estimation', '#3f73c9', 19, 20],
    ['Technical debt', '#8355bd', 22, 20],
  ] as const;
  view.capacity.development = {
    plannedSp: 242,
    forecastSp: 265,
    utilizationPct: 24200 / 265,
    band: 'green',
    categories: categories.map(([name, color, plannedSp, budgetSp]) => ({
      categoryId: name,
      name,
      color,
      plannedSp,
      budgetSp,
      overBudget: plannedSp > budgetSp,
      isArchived: false,
    })),
  };
  const sprints = [
    ['2702', 55, 52, 0],
    ['2704', 51, 50, 0],
    ['2706', 55, 58, 0],
    ['2708', 51, 36, 8],
    ['2710 IP', 53, 38, 0],
  ] as const;
  view.capacity.sprints.rows = sprints.map(
    ([name, forecast, committed, stretch]) => {
      const plannedSp = committed + stretch;
      const loadPct = (plannedSp * 100) / forecast;
      return {
        iterationId: name,
        name,
        kind: name.endsWith('IP') ? 'ip' : 'development',
        devDaysDisplay: forecast,
        forecastSpDisplay: forecast,
        committedSp: committed,
        bufferSp: 0,
        nonStretchSp: committed,
        stretchSp: stretch,
        plannedSp,
        loadPct,
        band: loadPct < 85 ? 'amber' : 'green',
      };
    },
  );
  view.capacity.raw = {
    mode: 'planned_utilization',
    label: 'Capacity utilization',
    grossFteDays: 100,
    totalUsedDays: 92,
    utilizationPct: 92,
    band: 'green',
    hasOverDeductedWarning: false,
    rows: [
      {
        key: 'dev',
        label: 'Development',
        days: 82,
        sharePct: 82,
        color: '#3f73c9',
      },
      {
        key: 'leave',
        label: 'Leaves',
        days: 10,
        sharePct: 10,
        color: '#e07f24',
      },
    ],
  };
  view.dependencies.items = [
    {
      kind: 'external',
      dependencyId: '1',
      trainId: view.context.train.id,
      direction: 'in',
      displayName: 'Card network certification',
      workItem: story,
      counterpartLabel: 'Compliance',
      targetSprintName: '2706',
      landingSprintName: '2707',
      expectedDate: '2027-01-12',
      sprintTimingStatus: 'late',
      calendarStatus: null,
      statusKind: 'late',
      statusLabel: 'Late · 2707',
      statusTone: 'red',
      statusTooltip: 'Required in 2706',
      predecessorIsDone: false,
    },
  ];
  view.risks.items = (
    ['owned', 'accepted', 'resolved', 'mitigated', 'unroamed'] as const
  ).map((roamStatus, i) => ({
    id: String(i),
    riskKey: 'R-0' + (i + 1),
    title: [
      'Card verification delay',
      'Slow rollout',
      'Login timeout',
      'Test queue backlog',
      'Vendor response pending',
    ][i]!,
    roamStatus,
    description: 'The certification window may move.',
    owner: null,
    dueSprintId: null,
    dueSprintName: null,
    dueDate: null,
    planText: 'Confirm dates with the provider.',
    outcome: null,
    outcomeNote: null,
    raisedAt: time,
    raisedBy: 'local:sm',
    mutationVersion: 1,
    links: [
      {
        id: '1',
        targetType: 'feature',
        targetId: feature.id,
        keyLabel: feature.featureKey,
        titleLabel: feature.name,
      },
    ],
    history: [
      {
        id: '1',
        eventType: 'raised',
        summary: 'Risk raised',
        createdAt: time,
        createdBy: 'local:sm',
      },
    ],
  }));
}

test('Team PI brief cards, palettes and dialogs at all three widths', async ({
  page,
  request,
}, info) => {
  test.setTimeout(180000);
  const f = await seedBacklog(request, 'Brief visual');
  try {
    const context = {
      teamId: f.team.id,
      trainId: f.train.id,
      piId: f.pi.id,
      explicit: true,
    };
    await page.addInitScript((context) => {
      sessionStorage.setItem('azusa:launch-handled', '1');
      localStorage.setItem('azusa:active-context:v1', JSON.stringify(context));
    }, context);
    const base = await workItemRequest<PiBriefView>(
      request,
      'pi-brief?' +
        new URLSearchParams({
          teamId: f.team.id,
          piId: f.pi.id,
          tz: 'Asia/Manila',
        }),
    );
    const filled = structuredClone(base);
    populate(filled, f.story);
    const empty = structuredClone(base);
    empty.features.items = [];
    const cards = page.locator('section[aria-labelledby^="brief-"]');
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    const capture = async (name: string, fullPage = true) => {
      // Clicking a capacity tab below the fold scrolls the sticky shell into
      // the middle of a full-page screenshot on single-column layouts.
      if (fullPage)
        await page.evaluate(() =>
          window.scrollTo({ top: 0, behavior: 'instant' }),
        );
      await page.mouse.move(0, 0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(page.viewportSize()!.width);
      await page.screenshot({
        path: info.outputPath(name + '.png'),
        fullPage,
        animations: 'disabled',
        caret: 'hide',
      });
    };
    for (const [state, view] of [
      ['empty', empty],
      ['populated', filled],
    ] as const) {
      await page.route('**/api/pi-brief?*', (route) =>
        route.fulfill({ json: view }),
      );
      await page.goto('/pi-brief');
      await expect(cards).toHaveCount(6);
      await page.evaluate(() => document.fonts.ready);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        const layout = () =>
          cards.evaluateAll((nodes) =>
            nodes.map((node) => {
              const { top, height } = node.getBoundingClientRect();
              return [top + window.scrollY, height];
            }),
          );
        let initial;
        for (const tab of ['Development', 'Raw', 'Sprints']) {
          await button(tab).click();
          await expect(button(tab)).toHaveAttribute('aria-pressed', 'true');
          await checkCards(cards, width);
          if (tab === 'Development') initial = await layout();
          else expect(await layout()).toEqual(initial);
          if (tab === 'Sprints' && view.capacity.sprints.rows.length) {
            const table = page.getByRole('table', {
              name: 'Capacity by Sprint',
            });
            expect(
              await table.evaluate(
                (el) =>
                  el.getBoundingClientRect().top -
                  el.parentElement!.getBoundingClientRect().top,
              ),
            ).toBe(0);
          }
          if (state === 'empty' && tab !== 'Sprints')
            await expect(cards.locator('svg[data-band="none"]')).toBeVisible();
          await capture([width, state, tab].join('-'));
        }
      }
      await page.unroute('**/api/pi-brief?*');
    }
    await button('Development').click();
    await contrast(
      page.locator('[aria-label="Risk rows"] li > span:first-child'),
    );
    await contrast(page.locator('[aria-label="Vote comments"] [data-score]'));
    expect(
      await page
        .locator('[aria-label="Votes by score"] i')
        .evaluateAll((bars) =>
          bars.map((b) => getComputedStyle(b).backgroundColor),
        ),
    ).toEqual([
      'rgb(217, 68, 58)',
      'rgb(224, 127, 36)',
      'rgb(242, 201, 76)',
      'rgb(62, 154, 91)',
      'rgb(63, 115, 201)',
    ]);
    const dialog = page.locator('dialog[open]').last();
    const snapshots = async (name: string, size: number) => {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await expect(dialog).toHaveCSS('width', size + 'px');
        expect(
          await dialog.evaluate((d) => d.scrollWidth - d.clientWidth),
        ).toBe(0);
        await capture(width + '-' + name, false);
      }
    };
    for (const [label, name, size] of [
      ['+ Objective', 'objective', 520],
      ['Record vote', 'vote', 440],
      ['+ Add comment', 'comment', 460],
      ['+ Risk', 'raise', 600],
    ] as const) {
      await button(label).click();
      await snapshots(name, size);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    }
    await page.getByRole('button', { name: /^Edit risk R-01/ }).click();
    await snapshots('edit-risk', 720);
    await button('+ Link item').click();
    await expect(dialog.getByRole('list', { name: 'Items' })).toBeVisible();
    await snapshots('link-items', 520);
  } finally {
    await f.cleanup(request);
  }
});
