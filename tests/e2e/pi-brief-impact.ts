import { expect, test, type APIRequestContext } from '@playwright/test';
import type { PiBriefView } from '@/domain/pi-brief';
import {
  chooseOption,
  seedWorkItems,
  workItemAction,
  workItemRequest,
} from '../support/work-items-browser-fixture';

async function impactFixture(request: APIRequestContext, name: string) {
  const f = await seedWorkItems(request, 'Brief ' + name);
  const scope = { teamId: f.team.id, piId: f.pi.id };
  const brief = () =>
    workItemRequest<PiBriefView>(
      request,
      'pi-brief?' + new URLSearchParams(scope),
    );
  const risk = (title: string, targetType: string, targetId: string) =>
    workItemRequest(request, 'pi-brief/risks', 'POST', {
      ...scope,
      title,
      links: [{ targetType, targetId }],
    });
  async function clearBrief() {
    const { objectives, risks } = await brief();
    for (const [path, items] of [
      ['objectives', objectives.items],
      ['risks', risks.items],
    ] as const) {
      for (const item of items)
        await workItemRequest(
          request,
          'pi-brief/' + path + '/' + item.id,
          'DELETE',
          {
            expectedMutationVersion: item.mutationVersion,
            confirmed: true,
            ...('features' in item && {
              expectedLinkedFeatureIds: item.features.map((row) => row.id),
            }),
          },
        );
    }
  }
  return { f, scope, brief, risk, clearBrief };
}

export function impactJourneys() {
  for (const surface of ['page', 'registry']) {
    test(
      'previews and reconciles PI and Team changes and deletion from the Feature ' +
        surface,
      async ({ page, request }) => {
        test.setTimeout(180_000);
        page.setDefaultTimeout(15_000);
        const { f, scope, brief, risk, clearBrief } = await impactFixture(
          request,
          surface,
        );
        const registry = surface === 'registry';
        const post = <T>(path: string, data: object) =>
          workItemRequest<T>(request, path, 'POST', data);
        const next = await post<{ id: string }>('organization/pis', {
          trainId: f.train.id,
          name: 'PI next',
          startDate: f.day(28),
          endDate: f.day(53),
        });
        const { project } = await post<{
          project: { id: string; name: string };
        }>('registry/projects', {
          trainId: f.train.id,
          name: 'Alternate project',
          color: '#2F62C8',
        });
        const extra = new Set<string>();
        const patch = (fields: object) =>
          workItemRequest(
            request,
            'registry/features/' + f.feature.id,
            'PATCH',
            fields,
          );
        try {
          await page.addInitScript(
            (context) => {
              sessionStorage.setItem('azusa:launch-handled', '1');
              localStorage.setItem(
                'azusa:active-context:v1',
                JSON.stringify(context),
              );
            },
            {
              trainId: f.train.id,
              teamId: f.adjacent.id,
              piId: next.id,
              explicit: true,
            },
          );
          await workItemRequest(request, 'work-items/' + f.story.id, 'PATCH', {
            piId: null,
          });
          await risk('Inherited story risk', 'work_item', f.story.id);
          const { dependency } = await post<{ dependency: { id: string } }>(
            'dependencies',
            { fromWorkItemId: f.lite.id, toWorkItemId: f.story.id },
          );
          await risk('Dependency risk', 'internal_dependency', dependency.id);
          for (const action of ['PI', 'Team', 'Delete']) {
            const feature =
              action === 'PI'
                ? f.feature
                : (
                    await post<{ feature: typeof f.feature }>(
                      'registry/features',
                      {
                        projectId: f.project.id,
                        owningTeamId: f.team.id,
                        piId: f.pi.id,
                        name: 'Change ' + action,
                        colorToken: 'sky',
                      },
                    )
                  ).feature;
            if (action !== 'PI') extra.add(feature.id);
            const text = 'Improve checkout ' + action;
            const title = 'Direct risk ' + action;
            await post('pi-brief/objectives', {
              ...scope,
              text,
              bvPlanned: 6,
              commitment: 'committed',
              featureIds: [feature.id],
            });
            await risk(title, 'feature', feature.id);
            const url = '/features/' + feature.id;
            if (!registry && action === 'PI') {
              const piPath = 'organization/pis/' + f.pi.id;
              await workItemRequest(request, piPath, 'PATCH', {
                recordStatus: 'archived',
              });
              try {
                for (const link of [text, title]) {
                  await page.goto(url);
                  await expect(
                    page.getByRole('button', {
                      name: /^Team: .*Adjacent.*Switch Team/,
                    }),
                  ).toBeVisible();
                  await page
                    .getByRole('link', { name: new RegExp(link) })
                    .click();
                  await expect(
                    page.getByRole('status').filter({
                      hasText: 'Team or PI is archived or unavailable',
                    }),
                  ).toBeVisible();
                  expect(new URL(page.url()).pathname).toBe(url);
                }
              } finally {
                await workItemRequest(request, piPath, 'PATCH', {
                  recordStatus: 'active',
                });
              }
              for (const link of [text, title]) {
                await page.goto(url);
                const linked = page.getByRole('link', {
                  name: new RegExp(link),
                });
                await expect(linked).toBeVisible();
                await expect(
                  page.getByRole('link', {
                    name: /Inherited story risk|Dependency risk/,
                  }),
                ).toHaveCount(0);
                await linked.click();
                await expect(page).toHaveURL(/\/pi-brief$/);
                await expect(
                  page.getByText(text, { exact: true }),
                ).toBeVisible();
                await expect(
                  page.getByText(title, { exact: true }),
                ).toBeVisible();
              }
            }
            await page.goto(registry ? '/projects' : url);
            if (registry) {
              await page
                .getByRole('button', { name: new RegExp(f.project.name) })
                .first()
                .click();
              await page
                .getByRole('button', { name: feature.name, exact: true })
                .click();
            }
            const container = registry
              ? page.getByRole('dialog', { name: 'Feature details' })
              : page.getByRole('main');
            const choose = async (label: string, value: string) => {
              await container.getByLabel(new RegExp('^' + label + ':')).click();
              await page
                .getByRole('button', { name: value, exact: true })
                .click();
            };
            if (action === 'PI') {
              await choose('Project', project.name);
              const change = page.getByRole('dialog', {
                name: 'Change project?',
              });
              await expect(change.getByLabel('Affected risks')).toHaveCount(0);
              await change.getByRole('button', { name: 'Confirm' }).click();
              await expect(
                container.getByLabel('Project: ' + project.name, {
                  exact: true,
                }),
              ).toBeVisible();
              const kept = await brief();
              expect(kept.objectives.items[0]?.features[0]?.id).toBe(
                feature.id,
              );
              expect(
                kept.risks.items.every((row) => row.links.length === 1),
              ).toBe(true);
              await choose('PI', 'PI next');
            } else if (action === 'Team') {
              await choose('Team', f.prefix + ' Adjacent');
            } else {
              await container
                .getByLabel(
                  registry
                    ? 'Actions for ' + feature.featureKey
                    : 'Feature actions',
                  { exact: true },
                )
                .click();
              await container
                .getByRole('button', { name: 'Delete feature', exact: true })
                .click();
            }
            const modal = page.getByRole('dialog').filter({
              has: page.getByRole('list', { name: 'Affected PI objectives' }),
            });
            await expect(
              modal.getByLabel('Affected PI objectives'),
            ).toContainText(text);
            await expect(modal.getByLabel('Affected risks')).toContainText(
              title,
            );
            if (action === 'PI') {
              await expect(modal.getByLabel('Affected risks')).toContainText(
                'Inherited story risk',
              );
              await expect(modal.getByLabel('Affected risks')).toContainText(
                'Dependency risk',
              );
            }
            const result = page.waitForResponse(
              (r) =>
                r.url().endsWith('/api/registry/features/' + feature.id) &&
                r.request().method() ===
                  (action === 'Delete' ? 'DELETE' : 'PATCH'),
            );
            await modal
              .getByRole('button', {
                name: action === 'Delete' ? 'Delete feature' : 'Confirm',
                exact: true,
              })
              .click();
            const saved = await result;
            expect(
              saved.request().postDataJSON().expectedImpactPreviewRevision,
            ).toBeTruthy();
            expect(saved.status()).toBe(200);
            if (action === 'Delete') extra.delete(feature.id);
            const after = await brief();
            expect(after.objectives.items).toMatchObject([
              { text, features: [] },
            ]);
            expect(after.risks.items).toHaveLength(action === 'PI' ? 3 : 1);
            for (const row of after.risks.items) expect(row.links).toEqual([]);
            await clearBrief();
          }
        } finally {
          await clearBrief();
          for (const id of extra)
            await workItemRequest(request, 'registry/features/' + id, 'DELETE');
          await patch({ projectId: f.project.id });
          await workItemRequest(
            request,
            'registry/projects/' + project.id,
            'DELETE',
          );
          await f.cleanup(request, { piIds: [next.id] });
        }
      },
    );
  }

  test('refreshes changed Work Item risk previews before confirming Move and Delete', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    page.setDefaultTimeout(15_000);
    const { f, brief, risk, clearBrief } = await impactFixture(
      request,
      'Work item',
    );
    try {
      await page.addInitScript(() =>
        sessionStorage.setItem('azusa:launch-handled', '1'),
      );
      await workItemRequest(request, 'work-items/' + f.lite.id, 'PATCH', {
        piId: f.pi.id,
      });
      for (const [item, moving] of [
        [f.story, true],
        [f.lite, false],
      ] as const) {
        await risk('Initial risk', 'work_item', item.id);
        await page.goto('/work-items/' + item.id);
        await workItemAction(page, moving ? 'Move to team' : 'Delete');
        const dialog = page.getByRole('dialog', {
          name: moving ? 'Move to another team' : 'Delete work item?',
        });
        if (moving) await chooseOption(dialog, 'Team', f.prefix + ' Adjacent');
        const list = dialog.getByLabel('Affected risks');
        await expect(list).toContainText('Initial risk');
        await expect(list).toContainText(/R-\d+/);
        await expect(list).toContainText('Not ROAMed');
        await risk('Added while open', 'work_item', item.id);
        const confirm = dialog.getByRole('button', {
          name: moving ? 'Move' : 'Delete item',
          exact: true,
        });
        await confirm.click();
        await expect(list).toContainText('Added while open');
        expect(
          (await brief()).risks.items.every((r) => r.links.length === 1),
        ).toBe(true);
        await confirm.click();
        await expect(dialog).toHaveCount(0);
        const after = await brief();
        expect(after.risks.items).toHaveLength(2);
        for (const row of after.risks.items) expect(row.links).toEqual([]);
        await clearBrief();
      }
    } finally {
      await clearBrief();
      await f.cleanup(request);
    }
  });
}
