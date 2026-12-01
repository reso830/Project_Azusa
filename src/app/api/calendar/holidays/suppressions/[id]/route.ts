import { restoreSuppressedHoliday } from '@/application/calendar/holiday-management-service';

import {
  organizationDb,
  organizationResponse,
  readId,
  type OrganizationRouteContext,
  requireNoQuery,
} from '@/app/api/organization/http';

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    requireNoQuery(request);
    return restoreSuppressedHoliday(await organizationDb(), id);
  });
}
