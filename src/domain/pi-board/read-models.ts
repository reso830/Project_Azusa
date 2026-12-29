import type { LoadResult } from '../capacity/types';
import type {
  OrderPlanCheckIssue,
  CrossTeamPlanCheckIssue,
  PiBoardCrossTeamMirrorCard,
  PiBoardExternalTrackerCard,
  PiBoardDependencyLine,
} from '../dependencies';
import type { FeatureColorToken } from '../registry/feature-palette';
import type { FeatureStatus } from '../registry/feature-rollup';
import type { WorkItemType } from '../work-items/constants';
import type { CATEGORY_SEMANTIC_ROLES } from '../categories/rules';
import type { computePlannedSpBreakdown } from './buffers';

export type PiBoardSprintColumn = ReturnType<
  typeof computePlannedSpBreakdown
> & {
  iterationId: string;
  name: string;
  kind: 'development' | 'ip';
  scheduledStartDate: string;
  scheduledEndDate: string;
  isCurrent: boolean;
  isEnded: boolean;
  isStarted: boolean;
  forecastSp: number | null;
  load: LoadResult | null;
};
export type PiBoardLane = {
  isExternalDependenciesLane: boolean;
  laneKey: string;
  projectId: string | null;
  isFallbackBufferLane: boolean;
  name: string;
  color: string;
  minHeightPx: number;
  savedHeightPx: number | null;
  effectiveHeightPx: number;
};
type Person = {
  id: string;
  fullName: string;
  initials: string;
  avatarColor: string;
};
type RecordStatus = 'active' | 'archived';
type Member = Person & { recordStatus: RecordStatus };
type Position = { visualLaneKey: string; xPx: number; yPx: number };
type Card = {
  id: string;
  title: string;
  sprintIndex: number;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  mutationVersion: number;
  placement: Position & { boardXPx: number; isAutoPlaced: boolean };
};
export type PiBoardWorkItemCard = Card & {
  planIssueTooltips: string[];
  crossTeamBadge: {
    kind: 'cross_team' | 'external';
    label: string;
    count: number;
  } | null;
  workItemKey: string;
  itemType: WorkItemType;
  projectId: string;
  sprintId: string;
  featureId: string | null;
  featureKey: string | null;
  featureName: string | null;
  featureColorToken: FeatureColorToken | null;
  sizeSp: number | null;
  commitmentType: 'committed' | 'stretch';
  stateId: string;
  stateName: string;
  stateType: 'waiting' | 'active' | 'done';
  isClosed: boolean;
  isBlocked: boolean;
  blockedReason: string | null;
  owner: Person | null;
  taskProgress: null;
};
export type PiBoardBufferCard = Card & {
  teamId: string;
  iterationId: string;
  categoryShortLabel: string;
  holder: Member | null;
  sizeSp: number;
  note: string | null;
  status: 'reserved' | 'released';
};
export type PiBoardFeatureBar = {
  id: string;
  featureKey: string;
  name: string;
  projectId: string;
  colorToken: FeatureColorToken;
  status: FeatureStatus;
  totalActiveSp: number;
  doneSp: number;
  inProgressSp: number;
  totalActiveStories: number;
  doneStories: number;
  startSprintIndex: number | null;
  endSprintIndex: number | null;
  isScheduledInPi: boolean;
  placementY: number | null;
};
export type BoardPlanCheckIssue =
  | OrderPlanCheckIssue
  | CrossTeamPlanCheckIssue
  | {
      kind: 'load';
      sprintId: string;
      sprintIndex: number;
      sprintName: string;
      severity: 'underutilized' | 'overloaded';
      loadPct: number | null;
      message: string;
    };
export type TeamPiBoardView = {
  crossTeamMirrors: PiBoardCrossTeamMirrorCard[];
  externalTrackers: PiBoardExternalTrackerCard[];
  dependencyLines: PiBoardDependencyLine[];
  today: string;
  timeZone: string;
  view: 'stories' | 'features';
  boardInstanceId: string | null;
  team: {
    id: string;
    name: string;
    trainId: string;
    trainName: string;
    sprintOffsetWorkdays: number;
  };
  pi: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    lifecycleStatus: 'planning' | 'in_progress' | 'closed';
  };
  sprints: PiBoardSprintColumn[];
  lanes: PiBoardLane[];
  categories: {
    id: string;
    name: string;
    shortLabel: string;
    color: string;
    semanticRole: (typeof CATEGORY_SEMANTIC_ROLES)[number] | null;
    recordStatus: RecordStatus;
  }[];
  features: PiBoardFeatureBar[];
  unscheduledFeatureCount: number;
  workItems: PiBoardWorkItemCard[];
  buffers: PiBoardBufferCard[];
  members: Member[];
  planChecks: BoardPlanCheckIssue[];
};
export type SaveBoardPlacementResult = {
  placement: Position & {
    boardInstanceId: string;
    subjectType:
      | 'work_item'
      | 'feature'
      | 'buffer'
      | 'external_dependency'
      | 'cross_team_mirror';
    subjectId: string;
  };
};
export type SaveLaneHeightResult = {
  laneLayout: { boardInstanceId: string; laneKey: string; heightPx: number };
};
export type DropBoardWorkItemResult = {
  workItem: Pick<
    PiBoardWorkItemCard,
    'id' | 'sprintId' | 'commitmentType' | 'mutationVersion'
  > & { piId: string };
  placement: Position;
  advisoryWarnings: { code: 'FEATURE_PI_MISMATCH'; message: string }[];
};
export type UpdateBufferResult = {
  buffer: Pick<
    PiBoardBufferCard,
    | 'id'
    | 'teamId'
    | 'iterationId'
    | 'categoryId'
    | 'sizeSp'
    | 'title'
    | 'note'
    | 'status'
    | 'mutationVersion'
  > & { holderMemberId: string | null };
};
export type CreateBufferResult = UpdateBufferResult & {
  placement: Position | null;
};
export type MoveBufferSprintResult = UpdateBufferResult & {
  placement: Position;
};
export type DeleteBufferResult = { deletedId: string };
