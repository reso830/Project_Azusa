import { createTeamRisk } from '@/application/pi-brief/risk-service';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';
import { readSprintClock, sprintClockQuery } from '@/app/api/work-items/http';
import { CreateRiskSchema } from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const clock = readSprintClock(request);
    const body = await readBody(request, CreateRiskSchema, sprintClockQuery);
    return createTeamRisk(await organizationDb(), body, clock);
  }, 201);
}
