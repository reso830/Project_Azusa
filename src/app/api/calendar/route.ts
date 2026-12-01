import { getTeamSprintCalendar } from '@/application/calendar/calendar-service';
import { CalendarViewQuerySchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readQuery,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return organizationResponse(async () => {
    const input = readQuery(request, CalendarViewQuerySchema);
    return getTeamSprintCalendar(await organizationDb(), input);
  });
}
