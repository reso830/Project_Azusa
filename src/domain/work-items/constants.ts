export const WORK_ITEM_TYPES = ['story', 'bug'] as const;
export const WORK_ITEM_LAYOUTS = ['full_story', 'light_story', 'bug'] as const;
export const APPROVED_STORY_POINTS = [0, 1, 2, 3, 5, 8, 13, 20] as const;
export const COMMITMENT_TYPES = ['committed', 'stretch', 'unplanned'] as const;
export const F007_COMMITMENT_TYPES = [
  COMMITMENT_TYPES[0],
  COMMITMENT_TYPES[1],
] as const;

export type WorkItemType = (typeof WORK_ITEM_TYPES)[number];
export type WorkItemLayout = (typeof WORK_ITEM_LAYOUTS)[number];
export type StoryPoints = (typeof APPROVED_STORY_POINTS)[number];
export type CommitmentType = (typeof COMMITMENT_TYPES)[number];

export const BUG_SEVERITIES = {
  s1: {
    label: 'Critical',
    description: 'Outage, data loss, or no workable alternative',
    color: '#D9443A',
  },
  s2: {
    label: 'Major',
    description: 'Important functionality broken with poor workaround',
    color: '#E8890C',
  },
  s3: {
    label: 'Moderate',
    description: 'Functionality works but is degraded',
    color: '#E9C46A',
  },
  s4: {
    label: 'Minor',
    description: 'Minor or cosmetic issue',
    color: '#A9ACB4',
  },
} as const;
export const BUG_ENVIRONMENTS = [
  'production',
  'staging',
  'qa',
  'development',
] as const;
export const BUG_ROOT_CAUSE_TYPES = {
  requirements: 'Requirements',
  design: 'Design',
  code: 'Code',
  integration: 'Integration',
  configuration: 'Configuration',
  data: 'Data',
  environment: 'Environment',
  third_party: 'Third-party',
} as const;

export type BugSeverity = keyof typeof BUG_SEVERITIES;
export type BugEnvironment = (typeof BUG_ENVIRONMENTS)[number];
export type BugRootCauseType = keyof typeof BUG_ROOT_CAUSE_TYPES;

export function getBugRootCauseTypeLabel(
  type: BugRootCauseType | null | undefined,
) {
  return type == null ? 'Not identified yet' : BUG_ROOT_CAUSE_TYPES[type];
}

export const STORY_REMOVED_REASONS = [
  'Not needed anymore',
  'Duplicate of another item',
  'Superseded by another item',
  'Moved out of scope by the PO',
] as const;
export const BUG_REMOVED_REASONS = [
  'Not reproducible',
  'Duplicate of another bug',
  'Works as designed',
  "Won't fix",
  'Not needed anymore',
] as const;
export type RemovedReason = (
  typeof STORY_REMOVED_REASONS | typeof BUG_REMOVED_REASONS
)[number];

export function isRemovedReasonForType(
  itemType: WorkItemType,
  reason: string,
): reason is RemovedReason {
  const reasons: readonly string[] =
    itemType === 'bug' ? BUG_REMOVED_REASONS : STORY_REMOVED_REASONS;
  return reasons.includes(reason);
}

export type WorkflowStateType = 'waiting' | 'active' | 'done';

export interface WorkflowState {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly stateType: WorkflowStateType;
  readonly color: string;
}

// These IDs are shared with the planned migration and must remain stable.
export const CANONICAL_WORKFLOW_STATES = [
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861001',
    slug: 'new',
    name: 'New',
    stateType: 'waiting',
    color: '#8A847C',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861002',
    slug: 'parked',
    name: 'Parked',
    stateType: 'waiting',
    color: '#C3B1E6',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861003',
    slug: 'active',
    name: 'Active',
    stateType: 'active',
    color: '#2F62C8',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861004',
    slug: 'quality_check',
    name: 'Quality Check',
    stateType: 'active',
    color: '#7A4CC2',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861005',
    slug: 'acceptance',
    name: 'Acceptance',
    stateType: 'waiting',
    color: '#C27A10',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861006',
    slug: 'triage',
    name: 'Triage',
    stateType: 'waiting',
    color: '#FFC8C8',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861007',
    slug: 'investigating',
    name: 'Investigating',
    stateType: 'active',
    color: '#F0C419',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861008',
    slug: 'correcting',
    name: 'Correcting',
    stateType: 'active',
    color: '#E9A23B',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861009',
    slug: 'verification',
    name: 'Verification',
    stateType: 'done',
    color: '#2E8B57',
  },
  {
    id: '4e4e45fc-9593-47a9-8e95-9c9251861010',
    slug: 'closed',
    name: 'Closed',
    stateType: 'done',
    color: '#2E7D46',
  },
] as const satisfies readonly WorkflowState[];

type CanonicalStateSlug = (typeof CANONICAL_WORKFLOW_STATES)[number]['slug'];

export const CANONICAL_WORKFLOW_DEFINITIONS = [
  {
    kind: 'delivery',
    name: 'Delivery',
    stateSlugs: [
      'new',
      'parked',
      'active',
      'quality_check',
      'acceptance',
      'closed',
    ],
    targetStateSlug: 'acceptance',
  },
  {
    kind: 'bug',
    name: 'Bug',
    stateSlugs: [
      'triage',
      'parked',
      'investigating',
      'correcting',
      'verification',
      'closed',
    ],
    targetStateSlug: 'verification',
  },
] as const satisfies readonly {
  kind: 'delivery' | 'bug';
  name: string;
  stateSlugs: readonly CanonicalStateSlug[];
  targetStateSlug: CanonicalStateSlug;
}[];
