import type { z } from 'zod';
import type { LoadBand, PiBriefRawCapacityView } from '../capacity/types';
import type {
  DependencyTimingStatus,
  evaluateExternalCalendarStatus,
} from '../dependencies/timing';
import type { FeatureStatus } from '../registry/feature-rollup';
import type { ConfidenceCounts, calculateConfidenceTally } from './confidence';
import type { RiskOutcomeSchema, RoamStatusSchema } from './risks';
import type { CreatePiObjectiveSchema, RiskLinkSchema } from './schemas';

type Named = { id: string; name: string };
type ContextRecord = Named & { recordStatus: 'active' | 'archived' };
type Sprint = Named & { kind: 'development' | 'ip' };
type Member = {
  memberId: string;
  fullName: string;
  initials: string;
  role: string;
  avatarColor: string | null;
};
type Feature = Named & { featureKey: string; colorToken: string };

export type FeatureLinkedObjectiveSummary = Pick<
  z.infer<typeof CreatePiObjectiveSchema>,
  'text' | 'commitment' | 'bvPlanned'
> & { id: string };
export type PiBriefObjectiveItem = FeatureLinkedObjectiveSummary & {
  sortOrder: number;
  mutationVersion: number;
  features: Feature[];
};
export type PiBriefConfidenceView = {
  current:
    | (ReturnType<typeof calculateConfidenceTally> & {
        id: string;
        counts: ConfidenceCounts;
        recordedAt: string;
      })
    | null;
  historyCount: number;
  comments: {
    id: string;
    score: number | null;
    text: string;
    createdAt: string;
  }[];
};
export type PiBriefFeatureItem = Feature & {
  rollupStatus: FeatureStatus;
  totalSp: number;
  spanStartIndex: number | null;
  spanEndIndex: number | null;
};
export type PiBriefCapacityView = {
  development: {
    plannedSp: number;
    forecastSp: number | null;
    utilizationPct: number | null;
    band: LoadBand;
    categories: {
      categoryId: string;
      name: string;
      color: string;
      plannedSp: number;
      budgetSp: number | null;
      overBudget: boolean;
      isArchived: boolean;
    }[];
  };
  raw: PiBriefRawCapacityView;
  sprints: {
    velocitySummary: { value: number | null; source: string; label: string };
    rows: {
      iterationId: string;
      name: string;
      kind: Sprint['kind'];
      devDaysDisplay: number;
      forecastSpDisplay: number | null;
      committedSp: number;
      bufferSp: number;
      nonStretchSp: number;
      stretchSp: number;
      plannedSp: number;
      loadPct: number | null;
      band: LoadBand;
    }[];
  };
};
export type PiBriefDependencyItem = {
  kind: 'internal' | 'external';
  dependencyId: string;
  trainId: string;
  direction: 'in' | 'out';
  displayName: string;
  workItem: { id: string; workItemKey: string; title: string };
  counterpartLabel: string;
  targetSprintName: string | null;
  landingSprintName: string | null;
  expectedDate: string | null;
  sprintTimingStatus: DependencyTimingStatus | 'arrived';
  calendarStatus: ReturnType<typeof evaluateExternalCalendarStatus> | null;
  statusKind: DependencyTimingStatus | 'arrived' | 'upcoming';
  statusLabel: string;
  statusTone: 'green' | 'amber' | 'red' | 'muted';
  statusTooltip: string | null;
  predecessorIsDone: boolean;
};
export type FeatureLinkedRiskSummary = {
  id: string;
  riskKey: string;
  title: string;
  roamStatus: z.infer<typeof RoamStatusSchema>;
};
export type PiBriefRiskItem = FeatureLinkedRiskSummary & {
  description: string | null;
  owner: Member | null;
  dueSprintId: string | null;
  dueSprintName: string | null;
  dueDate: string | null;
  planText: string | null;
  outcome: z.infer<typeof RiskOutcomeSchema> | null;
  outcomeNote: string | null;
  raisedAt: string;
  raisedBy: string;
  mutationVersion: number;
  links: (z.infer<typeof RiskLinkSchema> & {
    id: string;
    keyLabel: string;
    titleLabel: string;
    isRemovedTarget?: boolean;
  })[];
  history: {
    id: string;
    eventType: string;
    summary: string;
    createdAt: string;
    createdBy: string;
  }[];
};
export type PiBriefView = {
  context: {
    train: ContextRecord;
    team: ContextRecord;
    pi: ContextRecord & { startDate: string; endDate: string };
    readOnly: boolean;
    sprints: (Sprint & {
      scheduledStartDate: string;
      scheduledEndDate: string;
    })[];
    teamMembers: Member[];
  };
  objectives: {
    committedBvTotal: number;
    uncommittedBvTotal: number;
    items: PiBriefObjectiveItem[];
  };
  confidenceVote: PiBriefConfidenceView;
  features: { sprints: Sprint[]; items: PiBriefFeatureItem[] };
  capacity: PiBriefCapacityView;
  dependencies: { items: PiBriefDependencyItem[] };
  risks: { items: PiBriefRiskItem[] };
};
