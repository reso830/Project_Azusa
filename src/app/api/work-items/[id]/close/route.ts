import { closeWorkItem } from '@/application/work-items/work-item-lifecycle-service';
import { CloseWorkItemSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(CloseWorkItemSchema, closeWorkItem, {
  optional: true,
  sprintClock: true,
});
