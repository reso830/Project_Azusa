import {
  upsertPlannedOvertime,
  deletePlannedOvertime,
} from '@/application/calendar/calendar-service';
import {
  UpsertPlannedOvertimeSchema,
  DeletePlannedOvertimeQuerySchema,
} from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readQuery,
} from '@/app/api/organization/http';

export function PUT(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, UpsertPlannedOvertimeSchema);
    return upsertPlannedOvertime(await organizationDb(), input);
  });
}

export function DELETE(request: Request) {
  return organizationResponse(async () => {
    const input = readQuery(request, DeletePlannedOvertimeQuerySchema);
    return deletePlannedOvertime(await organizationDb(), input);
  });
}
