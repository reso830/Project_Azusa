import { createCeremony } from '@/application/calendar/calendar-service';
import { CreateCeremonySchema } from '@/domain/calendar/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, CreateCeremonySchema);
    return createCeremony(await organizationDb(), input);
  }, 201);
}
