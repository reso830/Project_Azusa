'use client';
import { useState } from 'react';
import { HolidayManagementContext } from '@/app/calendar/holidays/HolidayManagementContext';
import { LocationsPanel } from '../organization/LocationsPanel';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';

export function LocationsAndHolidaysSection({ today }: { today: string }) {
  const { refresh } = useOrganizationContext();
  const [revision, increment] = useState(0);
  async function refreshLocations() {
    increment((value) => value + 1);
    await refresh();
  }
  return (
    <>
      <SettingsHeading title="Locations and holidays">
        A Member’s Location determines their public holidays. Add company
        holidays and manage exceptions here.
      </SettingsHeading>
      <LocationsPanel onMutated={refreshLocations} />
      <HolidayManagementContext key={revision} today={today} />
    </>
  );
}
