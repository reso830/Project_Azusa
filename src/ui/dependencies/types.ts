import type { LinkedRisk } from '@/domain/dependencies';
import type { FeatureColorToken } from '@/domain/registry/feature-palette';

export type Direction = 'predecessor' | 'successor';
export type Endpoint = {
  id: string;
  workItemKey: string;
  title: string;
  trainId: string;
  teamId: string;
  sprintId: string | null;
  sprintName: string | null;
  featureKey: string | null;
  featureName: string | null;
  featureColorToken: FeatureColorToken | null;
  isRemoved?: boolean;
};
export type Candidate = Endpoint & {
  teamName: string;
  alreadyLinked: boolean;
  wouldCreateCycle: boolean;
  timingAdvisory: string | null;
};
export type ExternalRecord = {
  id: string;
  trainId: string;
  title: string;
  provider: string;
  contact: string | null;
  expectedDate: string | null;
  landingSprintId: string | null;
  landingSprintName: string | null;
  landingSprintManual: boolean;
  direction: Direction;
  status: 'upcoming' | 'arrived';
  mutationVersion: number;
  calendarStatus: { state: string; tone: string; label: string };
  linkedWorkItems: (Endpoint & { teamName: string; isRemoved: boolean })[];
  linkedRisks: LinkedRisk[];
};
export type InternalRecord = {
  id: string;
  from: Endpoint;
  to: Endpoint;
  name: string | null;
  displayName: string;
  linkedRisks: LinkedRisk[];
};
export type DependencyRef =
  | {
      kind: 'internal';
      id: string;
      fromWorkItemId: string;
      toWorkItemId: string;
    }
  | { kind: 'external'; id: string; trainId: string };
export type NewNeed = { title: string; provider: string; contact: string };
