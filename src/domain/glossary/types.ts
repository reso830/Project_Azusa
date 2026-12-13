import type { KumikoIconName } from '../../ui/icons/kumiko-icons';

export type GlossaryCategoryId =
  | 'org'
  | 'capacity'
  | 'work'
  | 'pi'
  | 'sprint'
  | 'flow'
  | 'metrics'
  | 'calendar'
  | 'settings';

export type GlossaryOrigin = 'azusa' | 'scrum' | 'safe' | 'practice';

export type GlossaryStatus = 'settled' | 'provisional' | 'future';

export type DestinationId =
  | 'capacity-planner'
  | 'team-calendar'
  | 'projects-and-features'
  | 'preferences-profile'
  | 'preferences-time-and-calendar'
  | 'preferences-start-up'
  | 'settings-arts-and-teams'
  | 'settings-iterations'
  | 'settings-locations-and-holidays'
  | 'settings-work-categories'
  | 'settings-planning-and-capacity'
  | 'settings-backup-and-data'
  | 'settings-workflows'
  | 'settings-sprint-board'
  | 'settings-tags'
  | 'settings-work-item-templates'
  | 'team-pi-board'
  | 'art-program-board'
  | 'team-pi-brief'
  | 'team-backlog'
  | 'sprint-planning'
  | 'sprint-board'
  | 'start-sprint'
  | 'close-sprint'
  | 'work-item'
  | 'work-item-bug'
  | 'dependencies'
  | 'plan-versions'
  | 'team-dashboard'
  | 'art-dashboard';
export interface GlossaryCategory {
  id: GlossaryCategoryId;
  label: string;
}
export type GlossaryDestination = { id: DestinationId; label: string } & (
  { implemented: true; route: string } | { implemented: false; route: null }
);
export interface GlossaryConfusion {
  targetId?: string;
  name: string;
  text: string;
}
export interface GlossaryTerm {
  id: string;
  name: string;
  abbr?: string;
  category: GlossaryCategoryId;
  origin: GlossaryOrigin;
  status: GlossaryStatus;
  def: string;
  shortDef?: string;
  icon?: KumikoIconName;
  tex?: string;
  formula?: string;
  rules: string[];
  examples: string[];
  differs?: string;
  note?: string;
  also: string[];
  legacy: string[];
  confuse: GlossaryConfusion[];
  where: DestinationId[];
  related: string[];
}
export interface GlossaryAlias {
  id: string;
  name: string;
  to: string;
  category: GlossaryCategoryId;
}

export type GlossaryHashResolution =
  | { kind: 'welcome' }
  | { kind: 'term'; term: GlossaryTerm; normalizedHash: string }
  | {
      kind: 'alias';
      term: GlossaryTerm;
      alias: GlossaryAlias;
      normalizedHash: string;
    }
  | { kind: 'not-found'; rawId: string };

export interface GlossaryFilterState {
  query: string;
  category: GlossaryCategoryId | 'all';
  origin: GlossaryOrigin | 'all';
  status: GlossaryStatus | 'all';
}

export type GlossaryListRow =
  | {
      kind: 'term';
      id: string;
      term: GlossaryTerm;
      preview: string; // term.def or "Older name: <matchedLegacy>"
      matchedLegacy: boolean;
    }
  | {
      kind: 'alias';
      id: string;
      alias: GlossaryAlias;
      targetTerm: GlossaryTerm;
      preview: string; // "See <targetTerm.name>"
    };

export interface GlossaryCategoryGroup {
  category: GlossaryCategory;
  rows: GlossaryListRow[];
}

export interface GlossaryFacetCounts {
  categories: Record<GlossaryCategoryId | 'all', number>;
  origins: Record<GlossaryOrigin | 'all', number>;
  statuses: Record<GlossaryStatus | 'all', number>;
}
