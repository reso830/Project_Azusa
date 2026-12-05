'use client';

import { HolidayManagementView } from '@/ui/calendar/HolidayManagementView';
import { useOrganizationContext } from '@/ui/shell/OrganizationContext';

export function HolidayManagementContext({
  today,
  revision,
  onMutated,
}: {
  today: string;
  revision: number;
  onMutated: () => void;
}) {
  const { trains, selected, loading, unavailable } = useOrganizationContext();
  return (
    <HolidayManagementView
      today={today}
      defaultTrainId={selected.train?.id}
      trains={trains}
      contextLoading={loading}
      contextUnavailable={unavailable}
      externalRevision={revision}
      onMutated={onMutated}
      embedded
    />
  );
}
