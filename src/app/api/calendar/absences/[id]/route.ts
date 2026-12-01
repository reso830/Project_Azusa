import { updateCalendarAbsence } from '@/application/calendar/calendar-service';
import { UpdateCalendarAbsenceSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readId,
  type OrganizationRouteContext,
  readBody,
} from '@/app/api/organization/http';

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const input = await readBody(request, UpdateCalendarAbsenceSchema);
    return updateCalendarAbsence(await organizationDb(), id, input);
  });
}
