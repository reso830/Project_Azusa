import {
  upsertOvertime,
  deleteOvertime,
} from '@/application/calendar/calendar-service';
import {
  UpsertOvertimeSchema,
  DeleteOvertimeQuerySchema,
} from '@/domain/calendar/schemas';
import { ValidationError } from '@/application/organization/errors';
import {
  organizationDb,
  localApiResponse,
  readBody,
  readQuery,
} from '@/app/api/organization/http';

export function PUT(request: Request) {
  return localApiResponse(async () => {
    const input = await readBody(request, UpsertOvertimeSchema);
    return upsertOvertime(await organizationDb(), input);
  });
}

export function DELETE(request: Request) {
  return localApiResponse(async () => {
    if (request.body !== null)
      throw new ValidationError(
        'Provide overtime deletion input in the query string.',
      );
    const input = readQuery(request, DeleteOvertimeQuerySchema);
    return deleteOvertime(await organizationDb(), input);
  });
}
