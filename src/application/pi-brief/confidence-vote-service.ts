import { and, asc, eq } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  calculateConfidenceTally,
  CreateVoteCommentSchema,
  RecordConfidenceVoteSchema,
  type PiBriefConfidenceView,
} from '@/domain/pi-brief';
import { confidenceVotes, voteComments } from '@/persistence/schema';
import {
  requireRecord,
  validate,
  writeOrganization,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import { lockActiveBriefContext } from './brief-guards';

type Scope = { teamId: string; piId: string };
const step = 'draft';

function voteScope({ teamId, piId }: Scope) {
  return and(
    eq(confidenceVotes.teamId, teamId),
    eq(confidenceVotes.piId, piId),
    eq(confidenceVotes.step, step),
  );
}

function tallyView(row: typeof confidenceVotes.$inferSelect) {
  const counts = {
    1: row.count1,
    2: row.count2,
    3: row.count3,
    4: row.count4,
    5: row.count5,
  };
  return {
    id: row.id,
    counts,
    ...calculateConfidenceTally(counts),
    recordedAt: row.recordedAt.toISOString(),
  };
}

function commentView({
  id,
  score,
  text,
  createdAt,
}: typeof voteComments.$inferSelect) {
  return { id, score, text, createdAt: createdAt.toISOString() };
}

function countReplacedTallies(tx: Tx, scope: Scope) {
  return tx.$count(
    confidenceVotes,
    and(voteScope(scope), eq(confidenceVotes.isCurrent, false)),
  );
}

export async function readConfidenceVoteInTx(
  tx: Tx,
  scope: Scope,
): Promise<PiBriefConfidenceView> {
  const [current] = await tx
    .select()
    .from(confidenceVotes)
    .where(and(voteScope(scope), eq(confidenceVotes.isCurrent, true)));
  const comments = await tx
    .select()
    .from(voteComments)
    .where(
      and(
        eq(voteComments.teamId, scope.teamId),
        eq(voteComments.piId, scope.piId),
        eq(voteComments.step, step),
      ),
    )
    .orderBy(asc(voteComments.createdAt), asc(voteComments.id));
  return {
    current: current ? tallyView(current) : null,
    historyCount: await countReplacedTallies(tx, scope),
    comments: comments.map(commentView),
  };
}

export async function recordConfidenceVote(db: PgliteDatabase, input: unknown) {
  const { counts, ...scope } = validate(RecordConfidenceVoteSchema, input);
  return writeOrganization(db, async (tx) => {
    await lockActiveBriefContext(tx, scope);
    await tx
      .update(confidenceVotes)
      .set({ isCurrent: false })
      .where(and(voteScope(scope), eq(confidenceVotes.isCurrent, true)));
    const row = requireRecord(
      await tx
        .insert(confidenceVotes)
        .values({
          ...scope,
          step,
          count1: counts[1],
          count2: counts[2],
          count3: counts[3],
          count4: counts[4],
          count5: counts[5],
        })
        .returning(),
      'Confidence vote',
    );
    return {
      tally: tallyView(row),
      historyCount: await countReplacedTallies(tx, scope),
    };
  });
}

export async function addVoteComment(db: PgliteDatabase, input: unknown) {
  const data = validate(CreateVoteCommentSchema, input);
  return writeOrganization(db, async (tx) => {
    await lockActiveBriefContext(tx, data);
    const row = requireRecord(
      await tx
        .insert(voteComments)
        .values({ ...data, step })
        .returning(),
      'Vote comment',
    );
    return { comment: commentView(row) };
  });
}
