import { expect, it } from 'vitest';
import {
  deriveFeatureStatus,
  computeFeatureProgress,
  deriveFeatureSprintSpan,
} from '@/domain/registry/feature-rollup';
import {
  UpdateFeatureSchema,
  CreateFeatureCommentSchema,
  FeatureImpactQuerySchema,
} from '@/domain/registry/schemas';
const waiting = {
  stateType: 'waiting',
  sprintId: null,
  sizeSp: 3,
  isRemoved: false,
} as const;
const done = {
  ...waiting,
  stateType: 'done',
  sprintId: 'b',
  sizeSp: 5,
} as const;
const active = {
  ...waiting,
  stateType: 'active',
  sprintId: 'a',
  sizeSp: null,
} as const;
const removed = { ...done, isRemoved: true, sprintId: 'c' };
const sprints = ['a', 'b', 'c'].map((iterationId) => ({
  iterationId,
  name: iterationId,
  kind: 'development' as const,
  isCurrent: iterationId === 'b',
}));
it('rolls up active Stories regardless of scheduling', () => {
  expect(deriveFeatureStatus([])).toBe('not_started');
  expect(deriveFeatureStatus([waiting, removed])).toBe('not_started');
  expect(deriveFeatureStatus([done, waiting])).toBe('in_progress');
  expect(deriveFeatureStatus([active])).toBe('in_progress');
  expect(deriveFeatureStatus([done, { ...active, isRemoved: true }])).toBe(
    'done',
  );
});
it('includes unscheduled and other PI estimates in totals but limits tiles and span to this PI', () => {
  const other = { ...active, sprintId: 'other', sizeSp: 2 };
  const items = [done, other, waiting, active, removed];
  expect(deriveFeatureSprintSpan(items, sprints)).toEqual({
    startSprintIndex: 0,
    endSprintIndex: 1,
  });
  expect(
    deriveFeatureSprintSpan([removed, waiting, other], sprints),
  ).toBeNull();
  expect(computeFeatureProgress(items, sprints)).toMatchObject({
    totalSp: 10,
    doneSp: 5,
    inProgressSp: 2,
    notStartedSp: 3,
    totalStories: 4,
    doneStories: 1,
    inProgressStories: 2,
    sprintTiles: [
      { sp: 0, storyCount: 1 },
      { sp: 5, storyCount: 1, isCurrent: true },
      { sp: 0, storyCount: 0 },
    ],
  });
});
it('requires real edits, valid preview targets and authored text only', () => {
  const rev = { expectedImpactPreviewRevision: 'a'.repeat(64) };
  expect(UpdateFeatureSchema.safeParse(rev).success).toBe(false);
  expect(UpdateFeatureSchema.safeParse({ ...rev, name: 'Test' }).success).toBe(
    true,
  );
  expect(
    UpdateFeatureSchema.safeParse({
      name: 'Test',
      expectedImpactPreviewRevision: 'bad',
    }).success,
  ).toBe(false);
  expect(FeatureImpactQuerySchema.safeParse({}).success).toBe(false);
  expect(
    FeatureImpactQuerySchema.safeParse({ piId: crypto.randomUUID() }).success,
  ).toBe(true);
  expect(CreateFeatureCommentSchema.parse({ body: ' hello ' })).toEqual({
    body: 'hello',
  });
  for (const body of [' ', 'a'.repeat(4001)])
    expect(CreateFeatureCommentSchema.safeParse({ body }).success).toBe(false);
  expect(
    CreateFeatureCommentSchema.safeParse({ body: 'x', actor: 'me' }).success,
  ).toBe(false);
});
