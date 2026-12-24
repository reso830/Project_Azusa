export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
} from '@/app/api/organization/http';
import { DependencyCandidatesQuerySchema } from '@/domain/dependencies';
import { searchDependencyCandidates } from '@/application/dependencies/dependency-service';
import { viewerTimezone } from '@/app/api/work-items/http';
import { readQuery } from '@/app/api/organization/http';
export function GET(request: Request) {
  return organizationResponse(async () => {
    const query = readQuery(request, DependencyCandidatesQuerySchema);
    const tz = viewerTimezone(request, query.tz);
    return searchDependencyCandidates(await organizationDb(), { ...query, tz });
  });
}
