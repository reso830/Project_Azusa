import {
  updateMilestone,
  deleteMilestone,
} from '@/application/calendar/calendar-service';
import { UpdateMilestoneSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readId,
  type OrganizationRouteContext,
  readBody,
  requireNoQuery,
} from '@/app/api/organization/http';

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const input = await readBody(request, UpdateMilestoneSchema);
    return updateMilestone(await organizationDb(), id, input);
  });
}

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    requireNoQuery(request);
    return deleteMilestone(await organizationDb(), id);
  });
}
