import { createCalendarAbsence } from '@/application/calendar/calendar-service';
import { CreateCalendarAbsenceInputSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  localApiResponse,
  readBody,
} from '@/app/api/organization/http';

export function POST(request: Request) {
  return localApiResponse(async () => {
    const input = await readBody(request, CreateCalendarAbsenceInputSchema);
    return createCalendarAbsence(await organizationDb(), input);
  }, 201);
}
