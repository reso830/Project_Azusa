import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import type {
  TeamTemplatesView,
  WorkItemDetail,
  WorkItemSummary,
} from '@/domain/work-items/read-models';

export async function workItemRequest<T>(
  request: APIRequestContext,
  path: string,
  method = 'GET',
  data?: object,
  status?: number,
): Promise<T> {
  const response = await request.fetch('/api/' + path, { method, data });
  const text = await response.text();
  expect(response.status(), `${method} ${path}: ${text}`).toBe(
    status ?? (method === 'POST' ? 201 : 200),
  );
  return JSON.parse(text) as T;
}

export async function seedWorkItems(request: APIRequestContext, suite: string) {
  const prefix = `F007 ${suite}`;
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const day = (offset: number) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + offset);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  };
  const post = <T = { id: string }>(path: string, data: object) =>
    workItemRequest<T>(request, path, 'POST', data);
  const train = await post('organization/trains', { name: prefix + ' ART' });
  const target = await post('organization/trains', {
    name: prefix + ' Target ART',
  });
  const team = await post('organization/teams', {
    trainId: train.id,
    name: prefix + ' Team',
  });
  const adjacent = await post('organization/teams', {
    trainId: train.id,
    name: prefix + ' Adjacent',
  });
  const remote = await post('organization/teams', {
    trainId: target.id,
    name: prefix + ' Remote',
  });
  const project = await post<{ project: { id: string; name: string } }>(
    'registry/projects',
    { trainId: train.id, name: prefix + ' Payments', color: '#2F62C8' },
  ).then((result) => result.project);
  const targetProject = await post<{ project: { id: string; name: string } }>(
    'registry/projects',
    { trainId: target.id, name: prefix + ' Target', color: '#2F62C8' },
  ).then((result) => result.project);
  const category = (
    trainId: string,
    name: string,
    shortLabel: string,
    semanticRole: string,
    color: string,
  ) =>
    post<{ id: string; name: string }>('categories', {
      trainId,
      name,
      shortLabel,
      semanticRole,
      color,
      kind: 'development',
    });
  const full = await category(
    train.id,
    'Feature development',
    'Feature',
    'feature',
    '#2E7D46',
  );
  const light = await category(
    train.id,
    'Enabler',
    'Enabler',
    'standard',
    '#E8890C',
  );
  const bug = await category(
    train.id,
    'SW maintenance',
    'Bug',
    'maintenance_bugs',
    '#D9443A',
  );
  const targetFull = await category(
    target.id,
    'Target feature',
    'Target',
    'feature',
    '#2E7D46',
  );
  await post('categories', {
    trainId: train.id,
    name: 'Overhead training',
    shortLabel: 'Training',
    color: '#67635C',
    kind: 'overhead',
  });
  const pi = await post('organization/pis', {
    trainId: train.id,
    name: 'PI 2027.1',
    startDate: day(0),
    endDate: day(25),
  });
  const sprint = await post(`organization/pis/${pi.id}/iterations`, {
    name: 'Sprint prefill',
    kind: 'development',
    startDate: day(0),
    endDate: day(11),
  });
  const feature = await post<{
    feature: { id: string; featureKey: string; name: string };
  }>('registry/features', {
    projectId: project.id,
    owningTeamId: team.id,
    piId: pi.id,
    name: prefix + ' Checkout',
    colorToken: 'sky',
  }).then((result) => result.feature);
  const template = await post('settings/work-item-templates', {
    teamId: team.id,
    layoutKind: 'full_story',
    checklistKind: 'dod',
    label: 'Code reviewed',
  });
  await post('settings/work-item-templates', {
    teamId: team.id,
    layoutKind: 'full_story',
    checklistKind: 'dor',
    label: 'Acceptance agreed',
  });
  await post('settings/work-item-templates', {
    teamId: team.id,
    layoutKind: 'light_story',
    checklistKind: 'dod',
    label: 'Webhook checked',
  });
  await post('settings/work-item-templates', {
    teamId: team.id,
    layoutKind: 'bug',
    checklistKind: 'dod',
    label: 'Regression tested',
  });
  const tags = suite.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  await post('tags', { name: `${tags}-legacy` });
  const work = (categoryId: string, title: string, fields: object = {}) =>
    post<WorkItemDetail>('work-items', {
      projectId: project.id,
      teamId: team.id,
      categoryId,
      title,
      ...fields,
    });
  const story = await work(full.id, prefix + ' default card', {
    featureId: feature.id,
    piId: pi.id,
    userStory: {
      asA: 'returning customer',
      iWant: 'a default card',
      soThat: 'checkout is faster',
    },
    description: 'A faster checkout.',
    acceptanceCriteria: ['The saved card is preselected'],
    tagNames: [`${tags}-checkout`],
    sizeSp: 5,
  });
  const lite = await work(light.id, prefix + ' webhook', {
    description: 'Process card updates.',
    acceptanceCriteria: ['Reject unsigned requests'],
  });
  const defect = await work(bug.id, prefix + ' Android flicker', {
    bug: {
      environment: 'production',
      actualResult: 'List flickers',
      expectedResult: 'Stable list',
      severity: 's3',
      reproSteps: ['Open saved cards', 'Refresh the list'],
    },
  });
  async function cleanup(
    request: APIRequestContext,
    extra: { iterationIds?: string[]; piIds?: string[] } = {},
  ) {
    for (const id of [train.id, target.id]) {
      const result = await workItemRequest<{ items: WorkItemSummary[] }>(
        request,
        `work-items?trainId=${id}&includeRemoved=true`,
      );
      for (const item of result.items)
        await workItemRequest(request, `work-items/${item.id}`, 'DELETE');
    }
    const tagList = await workItemRequest<{ id: string; name: string }[]>(
      request,
      `tags?q=${tags}-`,
    );
    for (const tag of tagList.filter(({ name }) => name.startsWith(tags + '-')))
      await workItemRequest(request, `tags/${tag.id}`, 'DELETE');
    await workItemRequest(request, `registry/features/${feature.id}`, 'DELETE');
    for (const row of [project, targetProject])
      await workItemRequest(request, `registry/projects/${row.id}`, 'DELETE');
    for (const id of [sprint.id, ...(extra.iterationIds ?? [])])
      await workItemRequest(request, `organization/iterations/${id}`, 'DELETE');
    for (const id of [pi.id, ...(extra.piIds ?? [])])
      await workItemRequest(
        request,
        `organization/pis/${id}?confirm=true`,
        'DELETE',
      );
    for (const id of [team.id, adjacent.id, remote.id]) {
      const { templates } = await workItemRequest<TeamTemplatesView>(
        request,
        `settings/work-item-templates?teamId=${id}`,
      );
      for (const groups of Object.values(templates))
        for (const entries of Object.values(groups))
          for (const template of entries)
            await workItemRequest(
              request,
              `settings/work-item-templates/${template.id}`,
              'DELETE',
            );
      await workItemRequest(
        request,
        `organization/teams/${id}?confirm=true`,
        'DELETE',
      );
    }
    for (const id of [train.id, target.id]) {
      const { categories } = await workItemRequest<{
        categories: { id: string }[];
      }>(request, `categories?trainId=${id}`);
      for (const row of categories)
        await workItemRequest(
          request,
          `categories/${row.id}?confirm=true`,
          'DELETE',
        );
      await workItemRequest(request, `organization/trains/${id}`, 'DELETE');
    }
  }
  return {
    prefix,
    train,
    target,
    team,
    adjacent,
    remote,
    project,
    targetProject,
    full,
    light,
    bug,
    targetFull,
    pi,
    sprint,
    day,
    feature,
    story,
    lite,
    defect,
    tags,
    template,
    cleanup,
  };
}

export type WorkItemsBrowserFixture = Awaited<ReturnType<typeof seedWorkItems>>;

export async function chooseOption(
  scope: Page | Locator,
  label: string,
  name: string | RegExp,
) {
  const trigger = scope
    .getByRole('button', { name: new RegExp('^' + label + ':') })
    .first();
  await trigger.click();
  await scope
    .getByRole('listbox', { name: label, exact: true })
    .getByRole('option', { name, exact: typeof name === 'string' })
    .click();
}

export async function workItemAction(scope: Page | Locator, name: string) {
  const trigger = scope.getByLabel('Work item actions', { exact: true });
  await expect(trigger).not.toHaveAttribute('aria-disabled', 'true');
  const menu = trigger.locator('..');
  if (
    !(await menu.evaluate((element) => (element as HTMLDetailsElement).open))
  ) {
    await trigger.focus();
    await trigger.press('Enter');
  }
  await expect(menu).toHaveJSProperty('open', true);
  await scope.getByRole('button', { name, exact: true }).click();
}

export async function startCreation(
  page: Page,
  fixture: WorkItemsBrowserFixture,
  category: string,
) {
  const picker = page.getByRole('dialog', {
    name: 'New work item',
    exact: true,
  });
  const art = picker.getByRole('button', { name: /^ART:/ });
  await expect(picker.getByRole('radio').first()).toBeVisible();
  if (
    (await art.count()) &&
    !(await art.getAttribute('aria-label'))?.includes(fixture.prefix + ' ART')
  ) {
    await chooseOption(picker, 'ART', fixture.prefix + ' ART');
  }
  await picker.getByRole('radio', { name: new RegExp(category) }).check();
  await picker.getByRole('button', { name: 'Next', exact: true }).click();
  const draft = page.getByRole('dialog', { name: 'New work item details' });
  await expect(
    draft.getByRole('textbox', { name: 'Title', exact: true }),
  ).toBeVisible();
  return draft;
}
