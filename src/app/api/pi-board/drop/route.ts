export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';
import { readSprintClock, sprintClockQuery } from '@/app/api/work-items/http';
import { DropBoardWorkItemSchema } from '@/domain/pi-board';
import { dropBoardWorkItem } from '@/application/pi-board/pi-board-service';
export function POST(request: Request) {
  return organizationResponse(async () => {
    const clock = readSprintClock(request);
    const body = await readBody(
      request,
      DropBoardWorkItemSchema,
      sprintClockQuery,
    );
    return dropBoardWorkItem(await organizationDb(), body, clock);
  });
}
