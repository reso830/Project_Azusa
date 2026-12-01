import {
  updateOperationalHoliday,
  deleteOperationalHoliday,
} from '@/application/calendar/holiday-management-service';
import {
  UpdateOperationalHolidaySchema,
  DeleteHolidayQuerySchema,
} from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readId,
  type OrganizationRouteContext,
  readBody,
  readQuery,
} from '@/app/api/organization/http';

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const input = await readBody(request, UpdateOperationalHolidaySchema);
    return updateOperationalHoliday(await organizationDb(), id, input);
  });
}

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const input = readQuery(request, DeleteHolidayQuerySchema);
    return deleteOperationalHoliday(await organizationDb(), id, input);
  });
}
