import { createCalendarAbsence } from '@/application/calendar/calendar-service';
import { CreateCalendarAbsenceSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, CreateCalendarAbsenceSchema);
    return createCalendarAbsence(await organizationDb(), input);
  }, 201);
}
