import { moveWorkItemTeam } from '@/application/work-items/work-item-lifecycle-service';
import { MoveTeamSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(MoveTeamSchema, moveWorkItemTeam, {
  sprintClock: true,
});
