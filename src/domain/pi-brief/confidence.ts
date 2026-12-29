import { z } from 'zod';

const count = z.int32().nonnegative();
export const ConfidenceCountsSchema = z.strictObject({
  1: count,
  2: count,
  3: count,
  4: count,
  5: count,
});
export type ConfidenceCounts = z.infer<typeof ConfidenceCountsSchema>;

export function calculateConfidenceTally(counts: ConfidenceCounts) {
  let voteCount = 0,
    weightedSum = 0;
  for (const [score, n] of Object.entries(
    ConfidenceCountsSchema.parse(counts),
  )) {
    voteCount += n;
    weightedSum += Number(score) * n;
  }
  return {
    voteCount,
    average: voteCount ? Math.round((weightedSum * 10) / voteCount) / 10 : null,
  };
}
