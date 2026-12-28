import type { FeatureLinkedRiskSummary } from '../pi-brief/read-models';
import type { FeatureColorToken } from '../registry/feature-palette';
import type {
  ChecklistKind,
  ChecklistSource,
  ChecklistStatus,
} from './checklists';
import type {
  BugSeverity,
  CommitmentType,
  RemovedReason,
  StoryPoints,
  WorkflowState,
  WorkItemLayout,
  WorkItemType,
} from './constants';
import type {
  BugFields,
  DroppedFieldsSnapshot,
  UserStoryFields,
} from './conversion';

export interface TagSummary {
  id: string;
  name: string;
  itemCount: number;
}

export interface WorkItemSummary {
  id: string;
  workItemKey: string;
  itemType: WorkItemType;
  layout: WorkItemLayout;
  title: string;
  trainId: string;
  trainName: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  teamId: string;
  teamName: string;
  featureId: string | null;
  featureKey: string | null;
  featureName: string | null;
  featureColorToken: FeatureColorToken | null;
  categoryId: string;
  categoryName: string;
  categoryShortLabel: string;
  categoryColor: string;
  piId: string | null;
  piName: string | null;
  sprintId: string | null;
  sprintName: string | null;
  ownerId: string | null;
  ownerName: string | null;
  ownerInitials: string | null;
  ownerAvatarColor: string | null;
  sizeSp: StoryPoints | null;
  state: WorkflowState | null;
  isRemoved: boolean;
  removedReason: RemovedReason | null;
  bugSeverity: BugSeverity | null;
  commitmentType: CommitmentType;
  isBlocked: boolean;
  blockedReason: string | null;
  tags: readonly Pick<TagSummary, 'id' | 'name'>[];
  updatedAt: string;
}

export interface WorkItemAdvisoryWarning {
  code: 'featurePiMismatch' | 'targetAfterMilestone';
  message: string;
}

type HistoryEventType =
  | 'dependency_added'
  | 'dependency_updated'
  | 'dependency_removed'
  | 'external_dependency_linked'
  | 'external_dependency_unlinked'
  | 'created'
  | 'state_changed'
  | 'closed'
  | 'reopened'
  | 'removed'
  | 'restored'
  | 'size_changed'
  | 'severity_changed'
  | 'category_changed'
  | 'type_changed'
  | 'team_moved'
  | 'planning_changed'
  | 'blocked_changed'
  | 'root_cause_changed'
  | 'bug_report_changed'
  | 'checklist_changed'
  | 'duplicated';

export interface WorkItemHistoryEntry {
  id: string;
  eventType: HistoryEventType;
  summary: string;
  recordedAt: string;
  recordedBy: string;
  actorDisplayName: string;
  payloadJson: Readonly<Record<string, unknown>> & {
    readonly droppedSnapshot?: DroppedFieldsSnapshot;
  };
}

interface ChecklistItemView {
  id: string;
  checklistKind: ChecklistKind;
  label: string;
  status: ChecklistStatus;
  source: ChecklistSource;
  sortOrder: number;
}

export interface ChecklistGroupView {
  items: readonly ChecklistItemView[];
  completed: number;
  applicable: number;
}

interface PickerOption {
  id: string;
  name: string;
  isArchived?: boolean;
}

interface WorkItemPickerOptions {
  projects: readonly (PickerOption & { color: string })[];
  features: readonly (PickerOption & {
    projectId: string;
    teamId: string;
    featureKey: string;
    colorToken: FeatureColorToken;
  })[];
  categories: readonly (PickerOption & {
    shortLabel: string;
    layout: WorkItemLayout;
    color: string;
  })[];
  pis: readonly PickerOption[];
  sprints: readonly (PickerOption & {
    piId: string;
    startDate: string;
    endDate: string;
  })[];
  members: readonly (PickerOption & {
    initials: string;
    avatarColor: string;
    isTransferred?: boolean;
  })[];
  milestones: readonly (PickerOption & { date: string })[];
}

type AffectedRiskLinks = readonly {
  riskId: string;
  riskKey: string;
  title: string;
  roamStatus: FeatureLinkedRiskSummary['roamStatus'];
  linkTypes: ('work_item' | 'internal_dependency' | 'external_dependency')[];
}[];

export interface WorkItemDetail extends WorkItemSummary {
  dependencies: import('../dependencies').WorkItemDependenciesView;
  affectedRiskLinksOnDelete: AffectedRiskLinks;
  affectedRiskLinksOnTeamMove: AffectedRiskLinks;
  mutationVersion: number;
  createdByDuplicate: boolean;
  closeActionLabel: string;
  description: string;
  stretchReason: string | null;
  removedNote: string | null;
  targetDate: string | null;
  milestoneId: string | null;
  createdAt: string;
  createdBy: string;
  updatedBy: string;
  createdByDisplayName: string;
  updatedByDisplayName: string;
  userStory: UserStoryFields | null;
  bug: BugFields | null;
  warnings: readonly WorkItemAdvisoryWarning[];
  workflow: { id: string; name: string; states: readonly WorkflowState[] };
  canDelete: boolean;
  deleteBlockedReason: string | null;
  checklists: Partial<Record<ChecklistKind, ChecklistGroupView>>;
  reproSteps: readonly { id: string; stepText: string; sortOrder: number }[];
  comments: readonly {
    id: string;
    body: string;
    createdAt: string;
    createdBy: string;
    authorDisplayName: string;
    authorInitials: string;
    authorAvatarColor: string | null;
  }[];
  history: readonly WorkItemHistoryEntry[];
  relatedSourceItem: Pick<
    WorkItemSummary,
    'id' | 'workItemKey' | 'title'
  > | null;
  pickerOptions: WorkItemPickerOptions;
}

interface ChecklistTemplateItemView {
  id: string;
  label: string;
  sortOrder: number;
}

export interface TeamTemplatesView {
  team: PickerOption;
  templates: {
    full_story: {
      dor: readonly ChecklistTemplateItemView[];
      dod: readonly ChecklistTemplateItemView[];
    };
    light_story: { dod: readonly ChecklistTemplateItemView[] };
    bug: {
      dor: readonly ChecklistTemplateItemView[];
      dod: readonly ChecklistTemplateItemView[];
    };
  };
}
