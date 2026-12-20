export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
  readQuery,
} from '@/app/api/organization/http';
import { viewerTimezone } from '@/app/api/work-items/http';
import { GetPiBoardQuerySchema } from '@/domain/pi-board';
import { readTeamPiBoard } from '@/application/pi-board/pi-board-service';
export function GET(request: Request) {
  return organizationResponse(async () => {
    const query = readQuery(request, GetPiBoardQuerySchema);
    const tz = viewerTimezone(request, query.tz);
    return readTeamPiBoard(await organizationDb(), { ...query, tz });
  });
}
