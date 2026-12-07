import {
  deleteOvertimeById,
  updateOvertimeById,
} from '@/application/calendar/calendar-service';
import { UpdateOvertimeByIdSchema } from '@/domain/calendar/schemas';
import {
  localApiResponse,
  organizationDb,
  readBody,
  readId,
  requireNoQuery,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return localApiResponse(async () => {
    const id = await readId(context);
    const input = await readBody(request, UpdateOvertimeByIdSchema);
    return updateOvertimeById(await organizationDb(), id, input);
  });
}

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return localApiResponse(async () => {
    const id = await readId(context);
    requireNoQuery(request);
    return deleteOvertimeById(await organizationDb(), id);
  });
}
