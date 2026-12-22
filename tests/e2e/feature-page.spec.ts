import { test, expect } from '@playwright/test';
import { seedBacklog } from '../support/backlog-browser-fixture';
import { workItemRequest } from '../support/work-items-browser-fixture';
import AxeBuilder from '@axe-core/playwright';
import { startCreation } from '../support/work-items-browser-fixture';
test('opens a Feature, creates linked Stories, comments, previews Project and PI changes', async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(15000);
  test.setTimeout(240000);
  const f = await seedBacklog(request, 'Feature journeys');
  const { project } = await workItemRequest<{
    project: { id: string; name: string };
  }>(request, 'registry/projects', 'POST', {
    trainId: f.train.id,
    name: 'Alternative payments',
    color: '#2F62C8',
  });
  try {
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

    await workItemRequest(
      request,
      'registry/features/' + f.feature.id + '/estimates',
      'POST',
      { value: 4.5, unit: 'weeks' },
    );
    await page.goto('/projects');
    const art = page.getByLabel(/^ART: .*Switch ART$/);
    await expect(art).toBeVisible();
    if (!(await art.getAttribute('aria-label'))?.includes(f.prefix + ' ART')) {
      await art.click();
      await page
        .getByRole('button', { name: f.prefix + ' ART', exact: true })
        .click();
    }
    await page
      .getByRole('button', { name: new RegExp(f.project.name) })
      .first()
      .click();
    await page
      .getByRole('button', { name: f.feature.name, exact: true })
      .click();
    await page
      .getByRole('link', { name: 'Open as page' })
      .click({ timeout: 45000 });
    await expect(page).toHaveURL('/features/' + f.feature.id);
    await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible();
    await expect(page.getByText('Revision 1')).toBeVisible();
    await expect(page.getByText(/Local Scrum Master/).first()).toBeVisible();
    await expect(page.getByText(/local:sm/)).toHaveCount(0);
    const title = page.getByLabel('Feature title', { exact: true });
    const key = page.getByLabel('Feature key', { exact: true });
    const save = Promise.withResolvers<void>();
    await page.route(
      '**/api/registry/features/' + f.feature.id,
      async (route) => {
        await save.promise;
        await route.continue();
      },
      { times: 1 },
    );
    await title.fill('Updated checkout');
    await title.press('Enter');
    await expect(key).toBeDisabled();
    await expect(title).toBeDisabled();
    save.resolve();
    await expect(key).toBeEnabled();
    await page.reload();
    await expect(title).toHaveValue('Updated checkout');
    for (const width of [1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 900 });
      const issues = (await new AxeBuilder({ page }).analyze()).violations;
      expect(
        issues.map((v) => [
          v.id,
          v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
        ]),
      ).toEqual([]);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page
      .getByLabel('Add a comment')
      .fill('Review the acceptance criteria.');
    await page.getByRole('button', { name: 'Post comment' }).click();
    await expect(
      page.getByText('Review the acceptance criteria.', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'History', exact: true }).click();
    await expect(page.getByText(/Added estimate revision/)).toBeVisible();
    await page.getByRole('button', { name: 'Details', exact: true }).click();
    await page.getByRole('button', { name: '+ Story', exact: true }).click();
    const draft = await startCreation(page, f, 'Feature development');
    for (const another of [true, false]) {
      await expect(
        draft.getByRole('button', { name: /^Feature:/ }).first(),
      ).toContainText(f.feature.featureKey);
      await expect(
        draft.getByRole('button', { name: /^PI:/ }).first(),
      ).toContainText('PI 2027.1');
      await expect(
        draft.getByRole('button', { name: /Sprint: No sprint/ }).first(),
      ).toBeVisible();
      await draft
        .getByRole('textbox', { name: 'Title', exact: true })
        .fill(another ? 'First linked story' : 'Second linked story');
      await draft
        .getByRole('button', {
          name: another ? 'Create and add another' : 'Create',
          exact: true,
        })
        .click();
      if (another)
        await expect(
          draft.getByRole('textbox', { name: 'Title', exact: true }),
        ).toHaveValue('');
    }
    await expect(page.getByText('Second linked story')).toBeVisible();
    const scope = { teamId: f.team.id, piId: f.pi.id };
    const board = () =>
      workItemRequest<import('@/domain/pi-board').TeamPiBoardView>(
        request,
        'pi-board?' + new URLSearchParams(scope),
      );
    const placement = async () =>
      (await board()).workItems.find((c) => c.id === f.story.id)!.placement;
    await workItemRequest(request, 'pi-board/placement', 'PUT', {
      ...scope,
      view: 'stories',
      subjectType: 'work_item',
      subjectId: f.story.id,
      visualLaneKey: f.project.id,
      xPx: 25,
      yPx: 16,
    });
    expect((await placement()).isAutoPlaced).toBe(false);
    const dialog = page.getByRole('dialog');
    for (const [label, name, copy] of [
      ['Project', project.name, 'board placements'],
      ['PI', 'PI next', 'stay unchanged'],
    ] as const) {
      await page
        .getByRole('main')
        .getByLabel(new RegExp('^' + label + ':'))
        .click();
      await page.getByRole('button', { name, exact: true }).click();
      await expect(dialog).toContainText(copy);
      await dialog.getByRole('button', { name: 'Confirm' }).click();
      await expect(dialog).toHaveCount(0);
      if (label === 'Project')
        expect(await placement()).toMatchObject({
          isAutoPlaced: true,
          visualLaneKey: project.id,
        });
      await expect(
        page.getByRole('main').getByLabel(new RegExp('^' + label + ':')),
      ).toContainText(name);
    }
    const saved = await workItemRequest<{
      projectId: string;
      sprintId: string;
    }>(request, 'work-items/' + f.story.id);
    expect(saved.projectId).toBe(project.id);
    expect(saved.sprintId).toBe(f.sprint.id);
    const status = page.getByText('Status', { exact: true }).locator('..');
    await expect(status).toContainText('Not started');
    const story = await workItemRequest<
      import('@/domain/work-items/read-models').WorkItemDetail
    >(request, 'work-items/' + f.story.id);
    await workItemRequest(request, 'work-items/' + f.story.id, 'PATCH', {
      stateId: story.workflow.states.find((s) => s.stateType === 'active')!.id,
    });
    await page.reload();
    await expect(status).toContainText('In progress');
    const { stories } = await workItemRequest<{ stories: { id: string }[] }>(
      request,
      'registry/features/' + f.feature.id + '/page',
    );
    for (const child of stories)
      await workItemRequest(
        request,
        'work-items/' + child.id + '/close',
        'POST',
        { force: true },
        200,
      );
    await page.reload();
    await expect(status).toContainText('Done');
  } finally {
    await workItemRequest(
      request,
      'registry/features/' + f.feature.id,
      'PATCH',
      { projectId: f.project.id },
    );
    await workItemRequest(request, 'registry/projects/' + project.id, 'DELETE');
    await f.cleanup(request);
  }
});
