import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { seedWorkItems, workItemRequest } from './work-items-browser-fixture';

export async function seedBacklog(
  request: APIRequestContext,
  suite: string,
  blockedReason = 'Waiting for provider',
) {
  const f = await seedWorkItems(request, suite);
  const post = <T = { id: string }>(path: string, data: object) =>
    workItemRequest<T>(request, path, 'POST', data);
  await workItemRequest(request, `organization/pis/${f.pi.id}`, 'PATCH', {
    startDate: f.day(-14),
  });
  const sprint = (name: string, start: number, end: number) =>
    post(`organization/pis/${f.pi.id}/iterations`, {
      name,
      kind: 'development',
      startDate: f.day(start),
      endDate: f.day(end),
    });
  const ended = await sprint('Sprint ended', 14, 18);
  const create = (title: string, data: object = {}) =>
    post<WorkItemDetail>('work-items', {
      categoryId: f.full.id,
      projectId: f.project.id,
      teamId: f.team.id,
      title,
      sizeSp: 5,
      ...data,
    });
  const endedA = await create('Carry forward card settings', {
    piId: f.pi.id,
    sprintId: ended.id,
    featureId: f.feature.id,
  });
  const endedB = await create('Validate payment retries', {
    piId: f.pi.id,
    sprintId: ended.id,
  });
  const closed = await create('Review checkout flow', {
    piId: f.pi.id,
    sprintId: ended.id,
  });
  await workItemRequest(
    request,
    `work-items/${closed.id}/close`,
    'POST',
    { force: true },
    200,
  );
  await workItemRequest(
    request,
    `organization/iterations/${ended.id}`,
    'PATCH',
    { startDate: f.day(-14), endDate: f.day(-3) },
  );
  const future = await sprint('Sprint upcoming', 14, 18);
  const empty = await sprint('Sprint empty', 21, 25);
  await workItemRequest(request, `work-items/${f.story.id}`, 'PATCH', {
    sprintId: f.sprint.id,
  });
  const stretch = await create('Saved card fallback', {
    piId: f.pi.id,
    sprintId: f.sprint.id,
    featureId: f.feature.id,
    commitmentType: 'stretch',
    stretchReason: 'Risk',
  });
  const blocked = await create('Payment gateway timeout', {
    piId: f.pi.id,
    sprintId: f.sprint.id,
    isBlocked: true,
    blockedReason,
    targetDate: f.day(-1),
    sizeSp: 8,
  });
  const upcoming = await create('Improve order confirmation', {
    piId: f.pi.id,
    sprintId: future.id,
    featureId: f.feature.id,
  });
  const backlog = await create('Reconcile receipts', {
    piId: f.pi.id,
    sizeSp: 3,
  });
  const nextPi = await post('organization/pis', {
    trainId: f.train.id,
    name: 'PI next',
    startDate: f.day(28),
    endDate: f.day(39),
  });
  const other = await create('Other PI item', { piId: nextPi.id });
  return {
    ...f,
    ended,
    endedA,
    endedB,
    closed,
    future,
    empty,
    stretch,
    blocked,
    upcoming,
    backlog,
    nextPi,
    other,
    cleanup: (request: APIRequestContext) =>
      f.cleanup(request, {
        iterationIds: [ended.id, future.id, empty.id],
        piIds: [nextPi.id],
      }),
  };
}

export type BacklogFixture = Awaited<ReturnType<typeof seedBacklog>>;
export const backlogRow = (page: Page, item: { workItemKey: string }) =>
  page.locator(`[data-backlog-row="${item.workItemKey}"]`);
export const backlogSection = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });
export async function openBacklog(page: Page, f: BacklogFixture) {
  await page.goto('/backlog');
  await page.getByRole('button', { name: /^Team: .*Switch Team/ }).click();
  await page
    .getByRole('menuitemradio', { name: f.prefix + ' Team', exact: true })
    .click();
  await expect(backlogRow(page, f.story)).toBeVisible({ timeout: 30_000 });
}
