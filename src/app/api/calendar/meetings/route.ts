import { createMeeting } from '@/application/calendar/calendar-service';
import { CreateMeetingSchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, CreateMeetingSchema);
    return createMeeting(await organizationDb(), input);
  }, 201);
}
