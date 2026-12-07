type SettingsNavItem =
  | { label: string; href: string; disabled: false; availabilityNote?: never }
  | { label: string; disabled: true; availabilityNote: string; href?: never };

type SettingsNavGroup = { label: string; items: readonly SettingsNavItem[] };

export const SETTINGS_NAV_GROUPS: readonly SettingsNavGroup[] = [
  {
    label: 'Organization',
    items: [
      {
        label: 'ARTs and teams',
        href: '/settings/organization/arts-and-teams',
        disabled: false,
      },
      {
        label: 'Iterations',
        href: '/settings/organization/iterations',
        disabled: false,
      },
      {
        label: 'Locations and holidays',
        href: '/settings/organization/locations-and-holidays',
        disabled: false,
      },
    ],
  },
  {
    label: 'ART settings',
    items: [
      {
        label: 'Work categories',
        href: '/settings/art/work-categories',
        disabled: false,
      },
      {
        label: 'Workflows',
        disabled: true,
        availabilityNote: 'Available in F014',
      },
      {
        label: 'Flags and thresholds',
        disabled: true,
        availabilityNote: 'Available in F014 / F016',
      },
    ],
  },
  {
    label: 'Team settings',
    items: [
      {
        label: 'Planning and capacity',
        href: '/settings/team/planning-and-capacity',
        disabled: false,
      },
      {
        label: 'Work item templates',
        disabled: true,
        availabilityNote: 'Available in F007',
      },
      {
        label: 'Iteration board',
        disabled: true,
        availabilityNote: 'Available in F014',
      },
    ],
  },
  {
    label: 'App settings',
    items: [
      { label: 'Tags', disabled: true, availabilityNote: 'Available in F007' },
      {
        label: 'Backup and data',
        href: '/settings/app/backup-and-data',
        disabled: false,
      },
    ],
  },
];
