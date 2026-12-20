export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';
import { readSprintClock, sprintClockQuery } from '@/app/api/work-items/http';
import { CreateBufferSchema } from '@/domain/pi-board';
import { createBuffer } from '@/application/pi-board/buffer-service';
export function POST(request: Request) {
  return organizationResponse(async () => {
    const clock = readSprintClock(request);
    const body = await readBody(request, CreateBufferSchema, sprintClockQuery);
    return createBuffer(await organizationDb(), body, clock);
  }, 201);
}
