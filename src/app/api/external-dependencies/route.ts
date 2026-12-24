export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
} from '@/app/api/organization/http';
import { readBody } from '@/app/api/organization/http';
import { readSprintClock, sprintClockQuery } from '@/app/api/work-items/http';
import { CreateExternalDependencySchema } from '@/domain/dependencies';
import { createExternalDependency } from '@/application/dependencies/external-dependency-service';
import { ListExternalDependenciesQuerySchema } from '@/domain/dependencies';
import { listArtExternalDependencies } from '@/application/dependencies/external-dependency-service';
import { viewerTimezone } from '@/app/api/work-items/http';
import { readQuery } from '@/app/api/organization/http';
export function GET(request: Request) {
  return organizationResponse(async () => {
    const query = readQuery(request, ListExternalDependenciesQuerySchema);
    const tz = viewerTimezone(request, query.tz);
    return listArtExternalDependencies(await organizationDb(), {
      ...query,
      tz,
    });
  });
}
export function POST(request: Request) {
  return organizationResponse(async () => {
    const clock = readSprintClock(request);
    const body = await readBody(
      request,
      CreateExternalDependencySchema,
      sprintClockQuery,
    );
    return createExternalDependency(await organizationDb(), body, clock);
  }, 201);
}
