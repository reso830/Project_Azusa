import { getTeamPiBrief } from '@/application/pi-brief/pi-brief-read-service';
import {
  organizationDb,
  organizationResponse,
  readQuery,
} from '@/app/api/organization/http';
import { viewerTimezone } from '@/app/api/work-items/http';
import { PiBriefQuerySchema } from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return organizationResponse(async () => {
    const query = readQuery(request, PiBriefQuerySchema);
    const tz = viewerTimezone(request, query.tz);
    return getTeamPiBrief(await organizationDb(), { ...query, tz });
  });
}
