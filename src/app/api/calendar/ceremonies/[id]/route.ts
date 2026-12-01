import {
  updateCeremony,
  deleteCeremony,
} from '@/application/calendar/calendar-service';
import { UpdateCeremonySchema } from '@/domain/calendar/schemas';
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
    const input = await readBody(request, UpdateCeremonySchema);
    return updateCeremony(await organizationDb(), id, input);
  });
}

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    requireNoQuery(request);
    return deleteCeremony(await organizationDb(), id);
  });
}
