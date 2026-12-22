export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';
import { readSprintClock, sprintClockQuery } from '@/app/api/work-items/http';
import { SaveLaneHeightSchema } from '@/domain/pi-board';
import { saveLaneHeight } from '@/application/pi-board/pi-board-service';
export function PUT(request: Request) {
  return organizationResponse(async () => {
    const clock = readSprintClock(request);
    const body = await readBody(
      request,
      SaveLaneHeightSchema,
      sprintClockQuery,
    );
    return saveLaneHeight(await organizationDb(), body, clock);
  });
}
