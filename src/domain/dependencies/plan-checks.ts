import { formatDependencyDisplayName } from './classification';
import {
  evaluateInternalDependencyTiming,
  evaluateExternalSprintTiming,
} from './timing';
import type {
  OrderPlanCheckIssue,
  CrossTeamPlanCheckIssue,
  LoadPlanCheckIssue,
  UnifiedBoardPlanCheckIssue,
} from './read-models';
import type { TeamIterationSchedule } from '../organization/cadence';

type Item = {
  id: string;
  workItemKey: string;
  teamId: string;
  trainId: string;
  isRemoved: boolean;
  sprint: TeamIterationSchedule | null;
};
type Consumer = Item & { sprintIndex: number };
type Internal = {
  id: string;
  name: string | null;
  predecessor: Item & { title: string; teamName: string };
  toWorkItemId: string;
};
type External = {
  direction?: 'predecessor' | 'successor';
  id: string;
  trainId: string;
  provider: string;
  title: string;
  status: 'upcoming' | 'arrived';
  landingSprint: Pick<
    TeamIterationSchedule,
    'iterationId' | 'canonicalStartDate' | 'canonicalEndDate' | 'name'
  > | null;
};
type ExternalLink = { external: External; workItemId: string };
type DependencyIssue = OrderPlanCheckIssue | CrossTeamPlanCheckIssue;

function issue(
  item: Consumer,
  dependencyId: string,
  label: string,
  sprintName: string,
  direction: External['direction'] = 'predecessor',
) {
  const target = `${item.workItemKey} (${item.sprint!.name})`;
  return {
    dependencyId,
    targetWorkItemId: item.id,
    targetWorkItemKey: item.workItemKey,
    sprintIndex: item.sprintIndex,
    message:
      direction === 'successor'
        ? `${target} is needed by ${label} in an earlier Sprint (${sprintName}).`
        : `${target} depends on ${label}, which is delivered in a later Sprint (${sprintName}).`,
  };
}

export function evaluateDependencyPlanChecks(
  boardItems: readonly Consumer[],
  internalDeps: readonly Internal[],
  externalLinks: readonly ExternalLink[],
): DependencyIssue[] {
  const targets = new Map(
    boardItems.filter((i) => !i.isRemoved && i.sprint).map((i) => [i.id, i]),
  );
  const issues: DependencyIssue[] = [];
  for (const { id, name, predecessor: p, toWorkItemId } of internalDeps) {
    const s = targets.get(toWorkItemId);
    if (
      !s ||
      p.isRemoved ||
      !p.sprint ||
      evaluateInternalDependencyTiming(p, s) !== 'late'
    )
      continue;
    if (p.teamId === s.teamId && p.trainId === s.trainId) {
      issues.push({
        ...issue(s, id, p.workItemKey, p.sprint.name),
        kind: 'order',
        predecessorWorkItemId: p.id,
        predecessorWorkItemKey: p.workItemKey,
      });
    } else {
      const predecessorLabel =
        p.teamName +
        ' · ' +
        formatDependencyDisplayName(name, p.workItemKey, p.title);
      issues.push({
        ...issue(s, id, predecessorLabel, p.sprint.name),
        kind: 'cross_team',
        sourceKind: 'work_item',
        predecessorLabel,
      });
    }
  }
  for (const { external, workItemId } of externalLinks) {
    const s = targets.get(workItemId);
    if (
      !s ||
      !external.landingSprint ||
      evaluateExternalSprintTiming(external, s) !== 'late'
    )
      continue;
    const predecessorLabel = external.provider + ' · ' + external.title;
    issues.push({
      ...issue(
        s,
        external.id,
        predecessorLabel,
        external.landingSprint.name,
        external.direction,
      ),
      kind: 'cross_team',
      sourceKind: 'external_dependency',
      predecessorLabel,
    });
  }
  return issues.sort(compareIssues);
}
const priority = { order: 0, cross_team: 1, load: 2 };
function compareIssues(
  a: UnifiedBoardPlanCheckIssue,
  b: UnifiedBoardPlanCheckIssue,
) {
  return (
    priority[a.kind] - priority[b.kind] ||
    a.sprintIndex - b.sprintIndex ||
    (a.kind !== 'load' && b.kind !== 'load'
      ? Number(a.targetWorkItemKey.slice(3)) -
        Number(b.targetWorkItemKey.slice(3))
      : 0)
  );
}
export function mergeBoardPlanChecks(
  dependencyIssues: readonly DependencyIssue[],
  loadIssues: readonly LoadPlanCheckIssue[],
): UnifiedBoardPlanCheckIssue[] {
  return [...dependencyIssues, ...loadIssues].sort(compareIssues);
}
