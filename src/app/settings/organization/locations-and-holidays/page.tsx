import { getServerTodayIsoDate } from '@/domain/calendar/iso-week';
import { LocationsAndHolidaysSection } from '@/ui/settings/LocationsAndHolidaysSection';

export const dynamic = 'force-dynamic';

export default function LocationsAndHolidaysPage() {
  return <LocationsAndHolidaysSection today={getServerTodayIsoDate()} />;
}
