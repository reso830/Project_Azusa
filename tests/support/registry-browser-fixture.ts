import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { RegistryView } from '../../src/domain/registry/read-models';

export async function seedRegistry(request: APIRequestContext, suffix: string) {
  const cleanup: string[] = [];
  const artIds: string[] = [];
  async function create(path: string, data: object, resource = path) {
    const response = await request.post(`/api/organization/${path}`, { data });
    expect(response.ok(), await response.text()).toBe(true);
    const { id } = (await response.json()) as { id: string };
    cleanup.unshift(`/api/organization/${resource}/${id}`);
    return id;
  }
  async function dispose(request: APIRequestContext) {
    for (const art of artIds) {
      const response = await request.get(`/api/registry?trainId=${art}`);
      expect(response.ok(), await response.text()).toBe(true);
      const view = (await response.json()) as RegistryView;
      for (const feature of view.features)
        expect(
          (await request.delete(`/api/registry/features/${feature.id}`)).ok(),
        ).toBe(true);
      for (const project of view.projects)
        expect(
          (await request.delete(`/api/registry/projects/${project.id}`)).ok(),
        ).toBe(true);
    }
    for (const path of cleanup)
      expect((await request.delete(path)).ok()).toBe(true);
  }
  try {
    const artName = 'Payments ART ' + suffix;
    const otherArt = 'Lending ART ' + suffix;
    const artId = await create('trains', { name: artName });
    artIds.push(artId);
    artIds.push(await create('trains', { name: otherArt }));
    const teamId = await create('teams', { name: 'Palawan', trainId: artId });
    const otherTeamId = await create('teams', { name: 'Cebu', trainId: artId });
    const piId = await create('pis', {
      name: 'PI-2027.1',
      trainId: artId,
      startDate: '2027-01-01',
      endDate: '2027-03-26',
    });
    const otherPiId = await create('pis', {
      name: 'PI-2027.2',
      trainId: artId,
      startDate: '2027-03-29',
      endDate: '2027-06-18',
    });
    const iterationId = await create(
      `pis/${piId}/iterations`,
      {
        name: 'Registry Sprint',
        kind: 'development',
        startDate: '2027-01-04',
        endDate: '2027-01-15',
      },
      'iterations',
    );
    const context = {
      trainId: artId,
      teamId,
      piId,
      iterationId,
      explicit: true,
    };
    return {
      artId,
      artName,
      otherArt,
      teamId,
      otherTeamId,
      piId,
      otherPiId,
      context,
      dispose,
    };
  } catch (error) {
    await dispose(request);
    throw error;
  }
}
export async function openRegistry(
  page: Page,
  fixture: Awaited<ReturnType<typeof seedRegistry>>,
) {
  await page.addInitScript(
    (context) =>
      localStorage.setItem('azusa:active-context:v1', JSON.stringify(context)),
    fixture.context,
  );
  await page.goto('/projects');
  await expect(
    page.getByLabel(`ART: ${fixture.artName}. Switch ART`),
  ).toBeVisible({ timeout: 25_000 });
}
export async function registryPost(
  request: APIRequestContext,
  path: string,
  data: object,
) {
  const response = await request.post('/api/registry/' + path, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}
