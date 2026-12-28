import type { PiBriefObjectiveItem } from './read-models';

export function summarizeObjectiveBv(
  objectives: readonly Pick<PiBriefObjectiveItem, 'commitment' | 'bvPlanned'>[],
) {
  let committedBvTotal = 0,
    uncommittedBvTotal = 0;
  for (const { commitment, bvPlanned } of objectives) {
    if (commitment === 'committed') committedBvTotal += bvPlanned;
    else uncommittedBvTotal += bvPlanned;
  }
  return { committedBvTotal, uncommittedBvTotal };
}
