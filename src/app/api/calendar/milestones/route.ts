import { createMilestone } from '@/application/calendar/calendar-service';
import { CreateMilestoneSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, CreateMilestoneSchema);
    return createMilestone(await organizationDb(), input);
  }, 201);
}
