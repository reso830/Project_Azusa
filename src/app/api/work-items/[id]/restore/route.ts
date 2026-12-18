import { restoreWorkItem } from '@/application/work-items/work-item-lifecycle-service';
import { RestoreWorkItemSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(RestoreWorkItemSchema, restoreWorkItem, {
  optional: true,
  sprintClock: true,
});
