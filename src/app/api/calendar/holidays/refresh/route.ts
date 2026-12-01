import { refreshLibraryHolidays } from '@/application/calendar/holiday-management-service';
import { RefreshHolidaysSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, RefreshHolidaysSchema);
    return refreshLibraryHolidays(await organizationDb(), input);
  });
}
