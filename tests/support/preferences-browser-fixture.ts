import { expect, test as base, type APIRequestContext } from '@playwright/test';
import type { PreferencesStateResponse } from '../../src/application/preferences/preferences-service';
import { requestJson } from './calendar-browser-fixture';
import {
  capacityBrowserIds as ids,
  setCapacityFixtureActive,
} from './capacity-browser-fixture';

export function readPreferences(request: APIRequestContext) {
  return requestJson<PreferencesStateResponse>(request, 'preferences');
}

export function bindMember(request: APIRequestContext, memberId: string) {
  return requestJson<PreferencesStateResponse>(
    request,
    'preferences/operator',
    { memberId, detectedTimeZone: 'Asia/Manila' },
    'PUT',
  );
}

export function unlinkMember(request: APIRequestContext, memberId: string) {
  return requestJson<PreferencesStateResponse>(
    request,
    'preferences/operator',
    { memberId },
    'DELETE',
  );
}

export const preferencesTest = base.extend<{
  people: {
    sam: string;
    create: (fullName: string, initials: string) => Promise<string>;
  };
}>({
  people: async ({ request, context, baseURL }, provide) => {
    const origin = new URL(baseURL!).origin;
    const external: string[] = [];
    context.setDefaultTimeout(12_000);
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (new URL(url).origin === origin) return route.continue();
      external.push(url);
      return route.abort();
    });
    await context.routeWebSocket('**/*', (route) => {
      if (new URL(route.url()).host === new URL(origin).host)
        return route.connectToServer();
      external.push(route.url());
      return route.close();
    });

    expect((await readPreferences(request)).status).toBe('unlinked');
    const created: string[] = [];
    try {
      await setCapacityFixtureActive(request, true);
      const locations = await requestJson<{ id: string; code: string }[]>(
        request,
        'organization/locations',
      );
      const locationId = locations.find(({ code }) => code === 'PH')!.id;
      async function create(fullName: string, initials: string) {
        const { id } = await requestJson<{ id: string }>(
          request,
          'organization/members',
          {
            teamId: ids.team,
            locationId,
            fullName,
            initials,
            nickname: fullName.split(' ')[0],
            role: 'SM',
            avatarColor: '#1A1B22',
          },
        );
        created.push(id);
        return id;
      }
      await provide({ sam: await create('Sam Morales', 'SM'), create });
      expect(external).toEqual([]);
    } finally {
      try {
        const state = await readPreferences(request);
        if (state.activeMember)
          await unlinkMember(request, state.activeMember.id);
        else if (state.status === 'archived_or_missing') {
          for (const id of created) {
            const response = await request.delete('/api/preferences/operator', {
              data: { memberId: id },
            });
            if (response.ok()) break;
          }
        }
        for (const id of created) {
          await requestJson(
            request,
            `organization/members/${id}`,
            undefined,
            'DELETE',
          );
        }
      } finally {
        await setCapacityFixtureActive(request, false);
      }
    }
  },
});
