import {
  deleteCalendarAbsence,
  updateCalendarAbsence,
} from '@/application/calendar/calendar-service';
import { UpdateCalendarAbsenceSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  localApiResponse,
  readId,
  type OrganizationRouteContext,
  readBody,
  requireNoQuery,
} from '@/app/api/organization/http';

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return localApiResponse(async () => {
    const id = await readId(context);
    const input = await readBody(request, UpdateCalendarAbsenceSchema);
    return updateCalendarAbsence(await organizationDb(), id, input);
  });
}

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return localApiResponse(async () => {
    const id = await readId(context);
    requireNoQuery(request);
    return deleteCalendarAbsence(await organizationDb(), id);
  });
}
