export const dynamic = 'force-dynamic';
import { itemBodyHandler } from '@/app/api/work-items/http';
import { MoveBufferSprintSchema } from '@/domain/pi-board';
import { moveBufferSprint } from '@/application/pi-board/buffer-service';
export const POST = itemBodyHandler(MoveBufferSprintSchema, moveBufferSprint, {
  sprintClock: true,
});
