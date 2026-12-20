export const dynamic = 'force-dynamic';
import {
  itemBodyHandler,
  sprintClockQuery,
  viewerTimezone,
} from '@/app/api/work-items/http';
import {
  organizationDb,
  organizationResponse,
  readQuery,
  readId,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';
import { UpdateBufferSchema, DeleteBufferQuerySchema } from '@/domain/pi-board';
import {
  updateBuffer,
  deleteBuffer,
} from '@/application/pi-board/buffer-service';
export const PATCH = itemBodyHandler(UpdateBufferSchema, updateBuffer, {
  sprintClock: true,
});
const deletion = DeleteBufferQuerySchema.extend(sprintClockQuery.shape);
export function DELETE(request: Request, ctx: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(ctx);
    const { tz, ...query } = readQuery(request, deletion);
    const clock = { tz: viewerTimezone(request, tz) };
    return deleteBuffer(await organizationDb(), id, query, clock);
  });
}
