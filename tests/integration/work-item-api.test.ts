import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import * as work from '@/app/api/work-items/route';
import * as item from '@/app/api/work-items/[id]/route';
import * as draft from '@/app/api/work-items/draft-options/route';
import * as checklist from '@/app/api/work-items/[id]/checklists/route';
import * as check from '@/app/api/work-items/[id]/checklists/[itemId]/route';
import * as steps from '@/app/api/work-items/[id]/repro-steps/route';
import * as step from '@/app/api/work-items/[id]/repro-steps/[stepId]/route';
import * as comments from '@/app/api/work-items/[id]/comments/route';
import * as attach from '@/app/api/work-items/[id]/tags/route';
import * as detach from '@/app/api/work-items/[id]/tags/[tagId]/route';
import * as close from '@/app/api/work-items/[id]/close/route';
import * as reopen from '@/app/api/work-items/[id]/reopen/route';
import * as remove from '@/app/api/work-items/[id]/remove/route';
import * as restore from '@/app/api/work-items/[id]/restore/route';
import * as change from '@/app/api/work-items/[id]/change-type/route';
import * as move from '@/app/api/work-items/[id]/move-team/route';
import * as duplicate from '@/app/api/work-items/[id]/duplicate/route';
import * as undo from '@/app/api/work-items/[id]/undo-duplicate/route';
import * as templates from '@/app/api/settings/work-item-templates/route';
import * as template from '@/app/api/settings/work-item-templates/[id]/route';
import * as tags from '@/app/api/tags/route';
import * as tag from '@/app/api/tags/[id]/route';
import * as merge from '@/app/api/tags/[id]/merge/route';
import type { WorkItemDetail } from '@/domain/work-items';
import {
  FoundationError,
  getCachedDbError,
  getDbContext,
} from '@/persistence/client';
import { appMetadata } from '@/persistence/schema';
import { eq } from 'drizzle-orm';
import { workItemFixture } from '../support/work-item-fixture';

vi.mock(import('@/persistence/client'), async (original) => ({
  ...(await original()),
  getDbContext: vi.fn(),
  getCachedDbError: vi.fn(),
}));
let f: Awaited<ReturnType<typeof workItemFixture>>;
beforeAll(async () => {
  vi.setSystemTime(new Date('2027-01-20T12:00:00Z'));
  f = await workItemFixture();
}, 30000);
afterAll(async () => {
  await f?.client.close();
  vi.useRealTimers();
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getDbContext).mockResolvedValue({
    client: f.client,
    db: Object.assign(f.db, { $client: f.client }),
    dbDir: '',
    backupDir: '',
    migrationsFolder: '',
    startupBackup: { trigger: 'skipped_cold_start' },
    release: async () => {},
  });
});

function request(method: string, body?: unknown, query = '') {
  return new Request(`http://127.0.0.1/api/work-items${query}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
function ctx<T extends Record<string, string>>(params: T) {
  return { params: Promise.resolve(params) };
}

async function expectJson(
  response: Response | Promise<Response>,
  status: number,
): Promise<unknown> {
  const result = await response;
  const body: unknown = await result.json();
  expect(result.status, JSON.stringify(body)).toBe(status);
  expect(result.headers.get('cache-control')).toBe('no-store');
  return body;
}

async function error(
  response: Response | Promise<Response>,
  status: number,
  code: string,
) {
  expect(await expectJson(response, status)).toEqual({
    error: { code, message: expect.any(String), details: expect.any(Array) },
  });
}

it('serves strict lookup, lifecycle and editing routes with server-resolved actors and no caching', async () => {
  const options = await expectJson(
    draft.GET(request('GET', undefined, `?teamId=${f.team}`)),
    200,
  );
  expect(options).toMatchObject({
    members: expect.arrayContaining([expect.objectContaining({ id: f.owner })]),
    milestones: expect.arrayContaining([
      expect.objectContaining({ id: f.milestone }),
    ]),
    features: expect.arrayContaining([
      expect.objectContaining({ id: f.feature, colorToken: 'sky' }),
    ]),
  });
  await error(
    draft.GET(request('GET', undefined, '?teamId=invalid')),
    400,
    'VALIDATION_ERROR',
  );
  const created = (await expectJson(
    work.POST(request('POST', { ...f.storyInput, sprintId: f.sprint })),
    201,
  )) as WorkItemDetail;
  const context = ctx({ id: created.id });
  expect(created).toMatchObject({
    workItemKey: expect.stringMatching(/^WI-[1-9]\d*$/),
    createdBy: 'local:sm',
    createdByDisplayName: 'Local Scrum Master',
    updatedByDisplayName: 'Local Scrum Master',
    layout: 'full_story',
    sprintId: f.sprint,
    piId: f.pi,
    ownerId: null,
    pickerOptions: {
      features: expect.arrayContaining([
        expect.objectContaining({ id: f.feature, colorToken: 'sky' }),
      ]),
      sprints: expect.arrayContaining([
        expect.objectContaining({
          id: f.sprint,
          startDate: '2027-01-18',
          endDate: '2027-01-29',
        }),
      ]),
    },
  });
  expect(
    await expectJson(work.GET(request('GET', undefined, '?q=Checkout')), 200),
  ).toMatchObject({
    items: [expect.objectContaining({ id: created.id })],
    filters: { states: expect.any(Array) },
  });
  await error(
    work.GET(request('GET', undefined, '?q=x&q=y')),
    400,
    'VALIDATION_ERROR',
  );
  await error(
    work.GET(request('GET', undefined, '?includeRemoved=yes')),
    400,
    'VALIDATION_ERROR',
  );
  await error(
    item.GET(request('GET'), ctx({ id: 'not-a-uuid' })),
    400,
    'VALIDATION_ERROR',
  );
  await error(
    item.GET(request('GET'), ctx({ id: crypto.randomUUID() })),
    404,
    'NOT_FOUND',
  );
  await error(
    item.PATCH(request('PATCH', { actor: 'member:spoofed' }), context),
    400,
    'VALIDATION_ERROR',
  );
  expect(
    await expectJson(
      item.PATCH(request('PATCH', { teamId: f.nextTeam }), context),
      400,
    ),
  ).toMatchObject({ error: { message: 'Use Move to another team' } });
  await error(
    work.POST(
      new Request('http://127.0.0.1/api/work-items', {
        method: 'POST',
        body: '{',
      }),
    ),
    400,
    'VALIDATION_ERROR',
  );
  await f.db
    .insert(appMetadata)
    .values({ key: 'local_operator_member_id', value: { memberId: f.owner } });
  try {
    expect(
      await expectJson(
        comments.POST(request('POST', { body: 'Note' }), context),
        201,
      ),
    ).toMatchObject({ createdBy: `member:${f.owner}` });
    expect(
      await expectJson(
        item.PATCH(request('PATCH', { sizeSp: 3 }), context),
        200,
      ),
    ).toMatchObject({
      sizeSp: 3,
      comments: [{ authorDisplayName: 'Avery Chen' }],
    });
  } finally {
    await f.db
      .delete(appMetadata)
      .where(eq(appMetadata.key, 'local_operator_member_id'));
  }
  const entry = (await expectJson(
    checklist.POST(
      request('POST', { checklistKind: 'ac', label: 'Review' }),
      context,
    ),
    201,
  )) as { id: string };
  expect(
    await expectJson(close.POST(request('POST'), context), 200),
  ).toMatchObject({
    requiresConfirmation: true,
    incompleteItems: [{ id: entry.id }],
  });
  await expectJson(
    check.PATCH(
      request('PATCH', { status: 'na' }),
      ctx({ id: created.id, itemId: entry.id }),
    ),
    200,
  );
  await expectJson(close.POST(request('POST', { force: true }), context), 200);
  await error(close.POST(request('POST'), context), 409, 'CONFLICT');
  await error(
    remove.POST(request('POST', { reason: 'Not needed anymore' }), context),
    409,
    'CONFLICT',
  );
  await error(
    item.PATCH(request('PATCH', { title: 'Too late' }), context),
    409,
    'CONFLICT',
  );
  await error(
    comments.POST(request('POST', { body: 'Closed discussion' }), context),
    409,
    'CONFLICT',
  );
  await error(
    check.PATCH(
      request('PATCH', { status: 'done' }),
      ctx({ id: created.id, itemId: entry.id }),
    ),
    409,
    'CONFLICT',
  );
  await expectJson(reopen.POST(request('POST'), context), 200);
  await expectJson(
    remove.POST(request('POST', { reason: 'Not needed anymore' }), context),
    200,
  );
  await expectJson(restore.POST(request('POST'), context), 200);
  await expectJson(
    check.DELETE(request('DELETE'), ctx({ id: created.id, itemId: entry.id })),
    200,
  );
  const copied = (await expectJson(
    duplicate.POST(request('POST', { title: 'Copy' }), context),
    201,
  )) as WorkItemDetail;
  await error(undo.POST(request('POST'), context), 409, 'CONFLICT');
  await expectJson(undo.POST(request('POST'), ctx({ id: copied.id })), 200);
  const preview = (await expectJson(
    change.POST(
      request('POST', { targetCategoryId: f.bug, preview: true }),
      context,
    ),
    200,
  )) as { confirmationToken: string };
  await error(
    change.POST(
      request('POST', {
        targetCategoryId: f.bug,
        confirmationToken: 'old-token',
      }),
      context,
    ),
    409,
    'CONFLICT',
  );
  const bug = (await expectJson(
    change.POST(
      request('POST', {
        targetCategoryId: f.bug,
        confirmationToken: preview.confirmationToken,
      }),
      context,
    ),
    200,
  )) as WorkItemDetail;
  expect(
    await expectJson(
      move.POST(
        request('POST', {
          targetTrainId: f.art,
          targetTeamId: f.nextTeam,
          expectedMutationVersion: 0,
        }),
        context,
      ),
      409,
    ),
  ).toEqual({
    error: {
      code: 'CONFLICT',
      message: expect.any(String),
      details: [{ currentAffectedRisks: [] }],
      currentAffectedRisks: [],
    },
  });
  const moved = await expectJson(
    move.POST(
      request('POST', {
        targetTrainId: f.art,
        targetTeamId: f.nextTeam,
        expectedMutationVersion: bug.mutationVersion,
      }),
      context,
    ),
    200,
  );
  expect(moved).toMatchObject({ teamId: f.nextTeam });
  await expectJson(item.DELETE(request('DELETE'), context), 200);
  await error(item.GET(request('GET'), context), 404, 'NOT_FOUND');
});

it('exposes templates, Tags and ordered repro steps with their contracted HTTP statuses', async () => {
  const scope = { teamId: f.team, layoutKind: 'bug', checklistKind: 'dod' };
  const first = (await expectJson(
    templates.POST(request('POST', { ...scope, label: 'Retest' })),
    201,
  )) as { id: string };
  await expectJson(
    template.PATCH(
      request('PATCH', { label: 'Retest checkout' }),
      ctx({ id: first.id }),
    ),
    200,
  );
  await expectJson(
    templates.PUT(request('PUT', { ...scope, orderedIds: [first.id] })),
    200,
  );
  expect(
    await expectJson(
      templates.GET(request('GET', undefined, `?teamId=${f.team}`)),
      200,
    ),
  ).toMatchObject({
    templates: { bug: { dod: [{ label: 'Retest checkout' }] } },
  });
  await error(
    templates.POST(
      request('POST', {
        ...scope,
        layoutKind: 'light_story',
        checklistKind: 'dor',
        label: 'Invalid',
      }),
    ),
    400,
    'VALIDATION_ERROR',
  );
  const bug = (await expectJson(
    work.POST(
      request('POST', {
        ...f.storyInput,
        title: 'Bug route',
        categoryId: f.bug,
      }),
    ),
    201,
  )) as WorkItemDetail;
  const context = ctx({ id: bug.id });
  const repro = (await expectJson(
    steps.POST(request('POST', { stepText: 'Step' }), context),
    201,
  )) as { id: string };
  await error(
    step.PATCH(
      request('PATCH', { stepText: 'Step' }),
      ctx({ id: bug.id, stepId: 'bad' }),
    ),
    400,
    'VALIDATION_ERROR',
  );
  const stepContext = ctx({ id: bug.id, stepId: repro.id });
  await expectJson(
    step.PATCH(request('PATCH', { stepText: 'Updated step' }), stepContext),
    200,
  );
  await expectJson(
    steps.PUT(request('PUT', { orderedIds: [repro.id] }), context),
    200,
  );
  await expectJson(step.DELETE(request('DELETE'), stepContext), 200);
  const source = (await expectJson(
    tags.POST(request('POST', { name: 'Direct Tag' })),
    201,
  )) as { id: string; name: string };
  const target = (await expectJson(
    tags.POST(request('POST', { name: 'Other' })),
    201,
  )) as { id: string };
  await expectJson(
    tag.PATCH(request('PATCH', { name: 'Renamed' }), ctx({ id: target.id })),
    200,
  );
  await error(
    tags.POST(request('POST', { name: 'Direct_Tag' })),
    409,
    'CONFLICT',
  );
  await expectJson(
    attach.POST(request('POST', { tagId: source.id }), context),
    201,
  );
  await expectJson(
    attach.POST(request('POST', { name: source.name }), context),
    200,
  );
  await error(
    tag.DELETE(request('DELETE'), ctx({ id: source.id })),
    409,
    'CONFLICT',
  );
  await expectJson(
    merge.POST(
      request('POST', { targetTagId: target.id }),
      ctx({ id: source.id }),
    ),
    200,
  );
  expect(
    await expectJson(tags.GET(request('GET', undefined, '?q=rename')), 200),
  ).toMatchObject([{ id: target.id, itemCount: 1 }]);
  await expectJson(
    detach.DELETE(request('DELETE'), ctx({ id: bug.id, tagId: target.id })),
    200,
  );
  await expectJson(tag.DELETE(request('DELETE'), ctx({ id: target.id })), 200);
  await expectJson(
    template.DELETE(request('DELETE'), ctx({ id: first.id })),
    200,
  );
  expect(
    await expectJson(item.GET(request('GET'), context), 200),
  ).toMatchObject({
    checklists: { dod: { items: [{ label: 'Retest checkout' }] } },
  });
  await expectJson(item.DELETE(request('DELETE'), context), 200);
});

it('preserves the shared database and internal error envelopes', async () => {
  vi.mocked(getCachedDbError).mockReturnValue(
    new FoundationError(
      'migration',
      'Test unavailable',
      'Use a disposable backup',
    ),
  );
  await error(work.GET(request('GET')), 503, 'DB_UNAVAILABLE');
  vi.mocked(getCachedDbError).mockReturnValue(undefined);
  vi.mocked(getDbContext).mockRejectedValue(new Error('Test internal error'));
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await error(tags.GET(request('GET')), 500, 'INTERNAL_ERROR');
  } finally {
    logged.mockRestore();
  }
});
