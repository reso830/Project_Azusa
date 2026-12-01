import {
  getAnnualHolidays,
  createOperationalHoliday,
} from '@/application/calendar/holiday-management-service';
import {
  AnnualHolidaysQuerySchema,
  CreateOperationalHolidaySchema,
} from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readQuery,
  readBody,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return organizationResponse(async () => {
    const input = readQuery(request, AnnualHolidaysQuerySchema);
    return getAnnualHolidays(await organizationDb(), {
      year: String(input.year),
      trainId: input.trainId,
    });
  });
}

export function POST(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, CreateOperationalHolidaySchema);
    return createOperationalHoliday(await organizationDb(), input);
  }, 201);
}
