'use client';
import { useState } from 'react';
import {
  HolidayManagementView,
  type HolidayRefreshTarget,
} from '../calendar/HolidayManagementView';
import { LocationsPanel } from '../organization/LocationsPanel';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';

export function LocationsAndHolidaysSection({ today }: { today: string }) {
  const { refresh } = useOrganizationContext();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [refreshTarget, setRefreshTarget] = useState<HolidayRefreshTarget>();
  const [holidayRevision, setHolidayRevision] = useState(0);
  const [locationRevision, setLocationRevision] = useState(0);
  async function refreshLocations() {
    setHolidayRevision((value) => value + 1);
    await refresh();
  }
  return (
    <>
      <SettingsHeading title="Locations and holidays">
        Each Member has a Location, and that Location’s public holidays decide
        their working days. Holidays are seeded from public calendars. Add
        company holidays here.
      </SettingsHeading>
      <LocationsPanel
        year={year}
        onMutated={refreshLocations}
        revision={locationRevision}
        refreshLocation={setRefreshTarget}
      />
      <HolidayManagementView
        year={year}
        onYearChange={setYear}
        externalRevision={holidayRevision}
        onMutated={() => setLocationRevision((value) => value + 1)}
        refreshTarget={refreshTarget}
        onRefreshTargetChange={setRefreshTarget}
      />
    </>
  );
}
