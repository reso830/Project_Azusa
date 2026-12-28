import { it, expect } from 'vitest';
import * as brief from '@/domain/pi-brief';
import { expectPureDomainImports } from '../support/domain-imports';

it('keeps PI Brief imports inside the domain and Zod', () => {
  expectPureDomainImports('src/domain/pi-brief');
});

const context = {
  teamId: '00000000-0000-4000-8000-000000000001',
  piId: '00000000-0000-4000-8000-000000000002',
};
const version = { expectedMutationVersion: 1 };
const votes = { 1: 0, 2: 0, 3: 2, 4: 5, 5: 1 };
const empty = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

it('sums planned BV independently by objective commitment', () => {
  expect(brief.summarizeObjectiveBv([])).toEqual({
    committedBvTotal: 0,
    uncommittedBvTotal: 0,
  });
  expect(
    brief.summarizeObjectiveBv([
      ...[10, 8, 7, 6].map((bvPlanned) => ({
        commitment: 'committed' as const,
        bvPlanned,
      })),
      ...[5, 4].map((bvPlanned) => ({
        commitment: 'uncommitted' as const,
        bvPlanned,
      })),
    ]),
  ).toEqual({ committedBvTotal: 31, uncommittedBvTotal: 9 });
});

it('validates scoped objective writes, edits and confirmation', () => {
  const objective = {
    ...context,
    text: 'Outcome',
    commitment: 'committed',
    bvPlanned: 10,
  };
  expect(brief.CreatePiObjectiveSchema.parse(objective)).toEqual(objective);
  for (const bvPlanned of [0, 1.5, 11])
    expect(
      brief.CreatePiObjectiveSchema.safeParse({ ...objective, bvPlanned })
        .success,
    ).toBe(false);
  expect(brief.UpdatePiObjectiveSchema.safeParse(version).success).toBe(false);
  expect(
    brief.UpdatePiObjectiveSchema.safeParse({ ...version, featureIds: [] })
      .success,
  ).toBe(true);
  const deletion = {
    ...version,
    confirmed: true,
    expectedLinkedFeatureIds: [],
  };
  expect(brief.DeletePiObjectiveSchema.parse(deletion)).toEqual(deletion);
  expect(
    brief.DeletePiObjectiveSchema.safeParse({ ...deletion, confirmed: false })
      .success,
  ).toBe(false);
});

it('rounds weighted votes, distinguishes no tally and rejects invalid counts', () => {
  expect(brief.calculateConfidenceTally(votes)).toEqual({
    voteCount: 8,
    average: 3.9,
  });
  expect(brief.calculateConfidenceTally(empty)).toEqual({
    voteCount: 0,
    average: null,
  });
  expect(
    brief.RecordConfidenceVoteSchema.safeParse({ ...context, counts: empty })
      .success,
  ).toBe(false);
  for (const count of [-1, 0.5]) {
    const counts = { ...votes, 1: count };
    expect(() => brief.calculateConfidenceTally(counts)).toThrow();
    expect(
      brief.RecordConfidenceVoteSchema.safeParse({ ...context, counts })
        .success,
    ).toBe(false);
  }
});

it('keeps tallies and optional scored comments anonymous', () => {
  const tally = { ...context, counts: votes };
  expect(brief.RecordConfidenceVoteSchema.parse(tally)).toEqual(tally);
  expect(
    brief.RecordConfidenceVoteSchema.safeParse({
      ...tally,
      voterMemberId: context.teamId,
    }).success,
  ).toBe(false);
  const comment = { ...context, text: 'Concern' };
  expect(brief.CreateVoteCommentSchema.parse(comment)).toEqual(comment);
  expect(
    brief.CreateVoteCommentSchema.safeParse({ ...comment, score: 5 }).success,
  ).toBe(true);
  expect(
    brief.CreateVoteCommentSchema.safeParse({
      ...comment,
      createdBy: 'operator',
    }).success,
  ).toBe(false);
});

it('prefers explicit PI, falls back to Feature PI and retains existing removed links only', () => {
  const { teamId, piId } = context;
  const scope = { teamId, piId: null, featurePiId: piId };
  expect(brief.isWorkItemRetainedInTeamPi(scope, teamId, piId)).toBe(true);
  const item = { ...scope, isRemoved: false };
  expect(brief.isWorkItemInTeamPi(item, teamId, piId)).toBe(true);
  expect(
    brief.isWorkItemInTeamPi(
      { ...item, piId, featurePiId: null },
      teamId,
      piId,
    ),
  ).toBe(true);
  expect(
    brief.isWorkItemInTeamPi({ ...item, piId: 'other' }, teamId, piId),
  ).toBe(false);
  expect(brief.isWorkItemInTeamPi(item, 'other', piId)).toBe(false);
  const removed = { ...item, isRemoved: true };
  expect(brief.isWorkItemInTeamPi(removed, teamId, piId)).toBe(false);
  expect(brief.isWorkItemRetainedInTeamPi(removed, teamId, piId)).toBe(true);
  expect(brief.isWorkItemRetainedInTeamPi(removed, teamId, 'other')).toBe(
    false,
  );
});

it('formats positive risk keys and permits title-only risks with at most one due type', () => {
  expect([1, 10, 100].map(brief.formatRiskKey)).toEqual([
    'R-01',
    'R-10',
    'R-100',
  ]);
  expect(() => brief.formatRiskKey(0)).toThrow();
  const risk = { ...context, title: 'Delivery' };
  expect(brief.CreateRiskSchema.parse(risk)).toEqual(risk);
  expect(
    brief.CreateRiskSchema.safeParse({ ...risk, title: '  ' }).success,
  ).toBe(false);
  const due = { dueSprintId: context.piId, dueDate: '2026-07-01' };
  expect(brief.CreateRiskSchema.safeParse({ ...risk, ...due }).success).toBe(
    false,
  );
  expect(brief.UpdateRiskSchema.safeParse({ ...version, ...due }).success).toBe(
    false,
  );
  expect(
    brief.UpdateRiskSchema.safeParse({ ...version, ...due, dueSprintId: null })
      .success,
  ).toBe(true);
  expect(
    brief.DeleteRiskSchema.safeParse({ ...version, confirmed: true }).success,
  ).toBe(true);
  expect(brief.DeleteRiskSchema.safeParse(version).success).toBe(false);
});

it('requires a risk change and permits clearing existing values', () => {
  expect(brief.UpdateRiskSchema.safeParse(version).success).toBe(false);
  expect(
    brief.UpdateRiskSchema.safeParse({ ...version, title: undefined }).success,
  ).toBe(false);
  for (const change of [{ outcome: null }, { links: [] }, { planText: '' }]) {
    const patch = { ...version, ...change };
    expect(brief.UpdateRiskSchema.parse(patch)).toEqual(patch);
  }
});

it.each([
  ['unroamed', 'Mitigation plan'],
  ['resolved', 'Resolution'],
  ['owned', 'Mitigation plan'],
  ['accepted', 'Rationale'],
  ['mitigated', 'Mitigation plan'],
] as const)(
  'uses the %s plan label independently of actual outcome',
  (roamStatus, planLabel) => {
    expect(brief.ROAM_METADATA[roamStatus].planLabel).toBe(planLabel);
    for (const outcome of ['avoided', 'happened', null]) {
      expect(
        brief.UpdateRiskSchema.safeParse({ ...version, roamStatus, outcome })
          .success,
      ).toBe(true);
    }
  },
);

it('validates query context, timezone and risk candidate filters strictly', () => {
  expect(
    brief.PiBriefQuerySchema.safeParse({ ...context, tz: 'UTC' }).success,
  ).toBe(true);
  expect(
    brief.PiBriefQuerySchema.safeParse({ ...context, tz: 'Bad/Zone' }).success,
  ).toBe(false);
  expect(
    brief.RiskLinkCandidatesQuerySchema.safeParse({
      ...context,
      kind: 'stories',
    }).success,
  ).toBe(true);
  expect(
    brief.RiskLinkCandidatesQuerySchema.safeParse({ ...context, kind: 'art' })
      .success,
  ).toBe(false);
});
