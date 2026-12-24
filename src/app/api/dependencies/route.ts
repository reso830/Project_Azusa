export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
} from '@/app/api/organization/http';
import { readBody } from '@/app/api/organization/http';
import { readSprintClock, sprintClockQuery } from '@/app/api/work-items/http';
import { CreateInternalDependencySchema } from '@/domain/dependencies';
import { createInternalDependency } from '@/application/dependencies/dependency-service';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const clock = readSprintClock(request);
    const body = await readBody(
      request,
      CreateInternalDependencySchema,
      sprintClockQuery,
    );
    return createInternalDependency(await organizationDb(), body, clock);
  }, 201);
}
