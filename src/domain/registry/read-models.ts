import type { FeatureColorToken } from './feature-palette';
import type { HighLevelEstimateUnit } from './schemas';

type RecordStatus = 'active' | 'archived';

type RegistryOption = {
  id: string;
  name: string;
  recordStatus: RecordStatus;
};

type RegistryAudit = {
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
};

export type RegistryTrainOption = RegistryOption;
export type RegistryTeamOption = RegistryOption;
export type RegistryPiOption = RegistryOption & {
  startDate: string;
  endDate: string;
  lifecycleStatus: 'planning' | 'in_progress' | 'closed';
};

export type ProjectSummary = RegistryAudit & {
  id: string;
  trainId: string;
  name: string;
  description: string | null;
  color: string;
  featureCount: number;
  participatingTeams: RegistryTeamOption[];
};

export type EstimateRevisionView = {
  id: string;
  revisionNumber: number;
  estimateValue: number;
  estimateUnit: HighLevelEstimateUnit;
  note: string | null;
  createdAt: string;
  createdBy: string;
  editedAt: string | null;
  editedBy: string | null;
};

export type FeatureSummary = RegistryAudit & {
  id: string;
  trainId: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  owningTeamId: string;
  owningTeamName: string;
  owningTeamStatus: RecordStatus;
  piId: string;
  piName: string;
  piStatus: RecordStatus;
  featureKey: string;
  name: string;
  description: string | null;
  targetDate: string | null;
  colorToken: FeatureColorToken;
  currentEstimate: EstimateRevisionView | null;
  estimateRevisionCount: number;
};

export type FeatureDetail = FeatureSummary & {
  estimateHistory: EstimateRevisionView[];
};

export type RegistryView = {
  trains: RegistryTrainOption[];
  selectedTrainId: string | null;
  nextFeatureKey: string | null;
  teams: RegistryTeamOption[];
  pis: RegistryPiOption[];
  projects: ProjectSummary[];
  features: FeatureSummary[];
};

export function deriveParticipatingTeams(
  featuresForProject: readonly Pick<
    FeatureSummary,
    'owningTeamId' | 'owningTeamName' | 'owningTeamStatus'
  >[],
): RegistryTeamOption[] {
  const teams = new Map<string, RegistryTeamOption>();
  for (const feature of featuresForProject) {
    teams.set(feature.owningTeamId, {
      id: feature.owningTeamId,
      name: feature.owningTeamName,
      recordStatus: feature.owningTeamStatus,
    });
  }
  return [...teams.values()].sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'),
  );
}

export function deriveCurrentHighLevelEstimate(
  history: readonly EstimateRevisionView[],
): EstimateRevisionView | null {
  let current: EstimateRevisionView | null = null;
  for (const revision of history) {
    if (current === null || revision.revisionNumber > current.revisionNumber) {
      current = revision;
    }
  }
  return current;
}

export function formatHighLevelEstimate(
  value: number,
  unit: HighLevelEstimateUnit,
): string {
  const label = unit === 'sp' ? 'SP' : value === 1 ? unit.slice(0, -1) : unit;
  return `${value} ${label}`;
}
