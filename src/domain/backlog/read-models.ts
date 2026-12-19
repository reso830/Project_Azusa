import type {
  CommitmentType,
  WorkflowState,
  WorkItemType,
} from '../work-items/constants';

export type BacklogSectionKind =
  'ended_sprint' | 'current_sprint' | 'upcoming_sprint' | 'backlog';

export type BacklogFlagSummary = {
  blockedCount: number;
  missedTargetCount: number;
  agingCount: number;
};

export type BacklogRowFlags = {
  isBlocked: boolean;
  blockedReason: string | null;
  aging: { days: number; severity: 'amber' | 'red'; stateName: string } | null;
  missedTarget: { targetDate: string; daysLate: number } | null;
};

export type BacklogCarryOverInfo = {
  isCarriedOver: boolean;
  carriedOverFromSprintId: string | null;
  carriedOverFromSprintName: string | null;
};

type BacklogFeature = {
  id: string;
  featureKey: string;
  name: string;
  color: string;
  piId: string | null;
};

type BacklogOwner = {
  id: string;
  fullName: string;
  initials: string;
  avatarColor: string;
};

export type BacklogRow = {
  id: string;
  workItemKey: string;
  itemType: WorkItemType;
  title: string;
  backlogRank: number;
  mutationVersion: number;
  piId: string | null;
  sprintId: string | null;
  sizeSp: number | null;
  commitmentType: CommitmentType;
  category: {
    id: string;
    name: string;
    color: string;
    semanticRole: string | null;
  };
  feature: BacklogFeature | null;
  state: WorkflowState;
  owner: BacklogOwner | null;
  flags: BacklogRowFlags;
  carryOver: BacklogCarryOverInfo;
  hasFeaturePiMismatch: boolean;
};

export type BacklogSection = {
  key: string;
  kind: BacklogSectionKind;
  sprintId: string | null;
  name: string;
  scheduledStartDate: string | null;
  scheduledEndDate: string | null;
  sprintGoal: string | null;
  isSprintStarted: boolean;
  acceptsIncomingMoves: boolean;
  totalCount: number;
  totalSp: number;
  filteredCount: number;
  filteredSp: number;
  flags: BacklogFlagSummary;
  items: BacklogRow[];
};

export type BacklogFilterOptions = {
  features: Omit<BacklogFeature, 'piId'>[];
  owners: BacklogOwner[];
  states: Pick<WorkflowState, 'id' | 'slug' | 'name' | 'color'>[];
};

export type TeamBacklogView = {
  team: {
    id: string;
    name: string;
    trainId: string;
    trainName: string;
    sprintOffsetWorkdays: -1 | 0 | 1;
  };
  pi: { id: string; name: string; startDate: string; endDate: string } | null;
  today: string;
  hasActiveFilters: boolean;
  sections: BacklogSection[];
  filterOptions: BacklogFilterOptions;
};

export type MoveBacklogItemResult = {
  workItem: Pick<
    BacklogRow,
    | 'id'
    | 'workItemKey'
    | 'sprintId'
    | 'piId'
    | 'backlogRank'
    | 'commitmentType'
    | 'mutationVersion'
  >;
  stretchWasReset: boolean;
  advisoryWarnings: { code: 'FEATURE_PI_MISMATCH'; message: string }[];
};
