export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';
import { readSprintClock, sprintClockQuery } from '@/app/api/work-items/http';
import { SaveBoardPlacementSchema } from '@/domain/pi-board';
import { saveBoardPlacement } from '@/application/pi-board/pi-board-service';
export function PUT(request: Request) {
  return organizationResponse(async () => {
    const clock = readSprintClock(request);
    const body = await readBody(
      request,
      SaveBoardPlacementSchema,
      sprintClockQuery,
    );
    return saveBoardPlacement(await organizationDb(), body, clock);
  });
}
