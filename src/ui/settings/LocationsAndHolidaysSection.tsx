'use client';
import { useState } from 'react';
import { HolidayManagementContext } from '@/app/calendar/holidays/HolidayManagementContext';
import { LocationsPanel } from '../organization/LocationsPanel';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';

export function LocationsAndHolidaysSection({ today }: { today: string }) {
  const { refresh } = useOrganizationContext();
  const [holidayRevision, setHolidayRevision] = useState(0);
  const [locationRevision, setLocationRevision] = useState(0);
  async function refreshLocations() {
    setHolidayRevision((value) => value + 1);
    await refresh();
  }
  return (
    <>
      <SettingsHeading title="Locations and holidays">
        A Member’s Location determines their public holidays. Add company
        holidays and manage exceptions here.
      </SettingsHeading>
      <LocationsPanel
        today={today}
        onMutated={refreshLocations}
        revision={locationRevision}
      />
      <HolidayManagementContext
        today={today}
        revision={holidayRevision}
        onMutated={() => setLocationRevision((value) => value + 1)}
      />
    </>
  );
}
