import type { DestinationId, GlossaryDestination } from './types';
export const IMPLEMENTED_DESTINATION_ROUTES = {
  'team-backlog': '/backlog',
  'team-pi-board': '/',
  'team-pi-brief': '/pi-brief',
  'capacity-planner': '/capacity',
  'team-calendar': '/calendar',
  'projects-and-features': '/projects',
  'preferences-profile': '/preferences/profile',
  'preferences-time-and-calendar': '/preferences/time-and-calendar',
  'preferences-start-up': '/preferences/start-up',
  'settings-arts-and-teams': '/settings/organization/arts-and-teams',
  'settings-iterations': '/settings/organization/iterations',
  'settings-locations-and-holidays':
    '/settings/organization/locations-and-holidays',
  'settings-work-categories': '/settings/art/work-categories',
  'settings-planning-and-capacity': '/settings/team/planning-and-capacity',
  'settings-work-item-templates': '/settings/team/work-item-templates',
  'settings-tags': '/settings/app/tags',
  'work-item': '/work-items',
  'work-item-bug': '/work-items',
  'settings-backup-and-data': '/settings/app/backup-and-data',
} as const;
function implemented(
  id: keyof typeof IMPLEMENTED_DESTINATION_ROUTES,
  label: string,
): GlossaryDestination {
  return {
    id,
    label,
    implemented: true,
    route: IMPLEMENTED_DESTINATION_ROUTES[id],
  };
}
function future(id: DestinationId, label: string): GlossaryDestination {
  return { id, label, implemented: false, route: null };
}
export const GLOSSARY_DESTINATIONS: Record<DestinationId, GlossaryDestination> =
  {
    'capacity-planner': implemented('capacity-planner', 'Capacity planner'),
    'team-calendar': implemented('team-calendar', 'Team calendar'),
    'projects-and-features': implemented(
      'projects-and-features',
      'Projects & features',
    ),
    'preferences-profile': implemented(
      'preferences-profile',
      'Preferences › Profile',
    ),
    'preferences-time-and-calendar': implemented(
      'preferences-time-and-calendar',
      'Preferences › Time and calendar',
    ),
    'preferences-start-up': implemented(
      'preferences-start-up',
      'Preferences › Start-up',
    ),
    'settings-arts-and-teams': implemented(
      'settings-arts-and-teams',
      'Settings › ARTs and teams',
    ),
    'settings-iterations': implemented(
      'settings-iterations',
      'Settings › Iterations',
    ),
    'settings-locations-and-holidays': implemented(
      'settings-locations-and-holidays',
      'Settings › Locations and holidays',
    ),
    'settings-work-categories': implemented(
      'settings-work-categories',
      'Settings › Work categories',
    ),
    'settings-planning-and-capacity': implemented(
      'settings-planning-and-capacity',
      'Settings › Planning and capacity',
    ),
    'settings-backup-and-data': implemented(
      'settings-backup-and-data',
      'Settings › Backup and data',
    ),
    'settings-workflows': future('settings-workflows', 'Settings › Workflows'),
    'settings-sprint-board': future(
      'settings-sprint-board',
      'Settings › Sprint board',
    ),
    'settings-tags': implemented('settings-tags', 'Settings › Tags'),
    'settings-work-item-templates': implemented(
      'settings-work-item-templates',
      'Settings › Work item templates',
    ),
    'team-pi-board': implemented('team-pi-board', 'Team PI board'),
    'art-program-board': future('art-program-board', 'ART program board'),
    'team-pi-brief': implemented('team-pi-brief', 'Team PI brief'),
    'team-backlog': implemented('team-backlog', 'Team backlog'),
    'sprint-planning': future('sprint-planning', 'Sprint planning'),
    'sprint-board': future('sprint-board', 'Sprint board'),
    'start-sprint': future('start-sprint', 'Start sprint'),
    'close-sprint': future('close-sprint', 'Close sprint'),
    'work-item': implemented('work-item', 'Work item'),
    'work-item-bug': implemented('work-item-bug', 'Work item · Bug'),
    dependencies: future('dependencies', 'Dependencies'),
    'plan-versions': future('plan-versions', 'Plan versions'),
    'team-dashboard': future('team-dashboard', 'Team dashboard'),
    'art-dashboard': future('art-dashboard', 'ART dashboard'),
  };
export function getDestination(id: DestinationId) {
  return GLOSSARY_DESTINATIONS[id];
}
