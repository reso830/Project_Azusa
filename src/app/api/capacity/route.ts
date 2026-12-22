import { viewerTimezone, sprintClockQuery } from '@/app/api/work-items/http';
import { getTeamPiCapacity } from '@/application/capacity/capacity-service';
import { CapacityViewQuerySchema } from '@/domain/capacity/schemas';
import {
  organizationDb,
  organizationResponse,
  readQuery,
} from '../organization/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return organizationResponse(async () => {
    const { tz, ...input } = readQuery(
      request,
      CapacityViewQuerySchema.extend(sprintClockQuery.shape),
    );
    const options = { tz: viewerTimezone(request, tz) };
    return getTeamPiCapacity(await organizationDb(), input, options);
  });
}
