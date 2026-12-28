import type {
  BoardPlanCheckIssue,
  PiBoardWorkItemCard,
} from '../pi-board/read-models';
import type { classifyInternalDependency } from './classification';
import type {
  DependencyTimingStatus,
  evaluateExternalCalendarStatus,
} from './timing';

type Item = { id: string; workItemKey: string; title: string };
type RelatedItem = Item & {
  teamName: string;
  sprintName: string | null;
  isDone: boolean;
};
export type LinkedRisk = { id: string; riskKey: string; title: string };
type InternalLink = {
  dependencyId: string;
  linkedRisks: LinkedRisk[];
  displayName: string;
  timingStatus: DependencyTimingStatus;
};
type WorkItemLink = InternalLink & {
  name: string | null;
  note: string | null;
  scope: ReturnType<typeof classifyInternalDependency>;
  workItem: RelatedItem & {
    teamId: string;
    trainId: string;
    trainName: string;
    sprintId: string | null;
    stateName: string;
    stateColor: string;
    isRemoved: boolean;
  };
};
type ExternalSummary = {
  externalDependencyId: string;
  direction: 'predecessor' | 'successor';
  landingSprintManual: boolean;
  lastArrivedAt: Date | null;
  linkedRisks: LinkedRisk[];
  title: string;
  provider: string;
  expectedDate: string | null;
  landingSprintName: string | null;
  status: 'upcoming' | 'arrived';
};
type ExternalTiming = {
  calendarStatus: ReturnType<typeof evaluateExternalCalendarStatus>;
  sprintTimingStatus: DependencyTimingStatus | 'arrived';
};
type ExternalDetail = ExternalSummary & {
  landingSprintId: string | null;
  contact: string | null;
  note: string | null;
  mutationVersion: number;
};
export type WorkItemDependenciesView = {
  predecessors: WorkItemLink[];
  successors: WorkItemLink[];
  external: (ExternalDetail &
    ExternalTiming & { trainId: string; linkedWorkItemCount: number })[];
};
type FeatureItem = RelatedItem & { featureKey: string | null };
export type FeatureDependencyRow = InternalLink & {
  fromWorkItem: FeatureItem;
  toWorkItem: FeatureItem;
};
export type FeatureExternalDependencyRow = ExternalSummary &
  ExternalTiming & {
    trainId: string;
    consumingWorkItem: Item & { sprintName: string | null };
  };
export type FeatureDependenciesView = {
  internal: FeatureDependencyRow[];
  incoming: FeatureDependencyRow[];
  outgoing: FeatureDependencyRow[];
  external: FeatureExternalDependencyRow[];
};

type LaneCard = Pick<
  PiBoardWorkItemCard,
  'id' | 'sprintIndex' | 'placement' | 'title'
> & { consumingWorkItems: Item[] };
export type PiBoardCrossTeamMirrorCard = LaneCard & {
  sourceWorkItemId: string;
  workItemKey: string;
  sourceTeamId: string;
  sourceTeamName: string;
  sourceTrainId: string;
  sourceSprintId: string;
  sourceSprintName: string;
};
export type PiBoardExternalTrackerCard = LaneCard &
  ExternalDetail & { landingSprintId: string; landingSprintName: string };
export type PiBoardDependencyLine = {
  id: string;
  dependencyId: string;
  fromNodeId: string;
  toNodeId: string;
  toWorkItemId?: string;
  featureId: string | null;
  featureSwatchColor: string | null;
  style: 'same_feature' | 'cross_scope' | 'late';
} & (
  | {
      kind: 'internal';
      toNodeType: 'work_item';
      fromNodeType: 'work_item' | 'cross_team_mirror';
      timingStatus: DependencyTimingStatus;
    }
  | {
      kind: 'external';
      fromNodeType: 'external_dependency' | 'work_item';
      toNodeType: 'external_dependency' | 'work_item';
      timingStatus: ExternalTiming['sprintTimingStatus'];
    }
);
type Issue = {
  dependencyId: string;
  targetWorkItemId: string;
  targetWorkItemKey: string;
  sprintIndex: number;
  message: string;
};
export type OrderPlanCheckIssue = Issue & {
  kind: 'order';
  predecessorWorkItemId: string;
  predecessorWorkItemKey: string;
};
export type CrossTeamPlanCheckIssue = Issue & {
  kind: 'cross_team';
  sourceKind: 'work_item' | 'external_dependency';
  predecessorLabel: string;
};
export type LoadPlanCheckIssue = Extract<BoardPlanCheckIssue, { kind: 'load' }>;
export type UnifiedBoardPlanCheckIssue =
  OrderPlanCheckIssue | CrossTeamPlanCheckIssue | LoadPlanCheckIssue;
