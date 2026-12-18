import { removeWorkItem } from '@/application/work-items/work-item-lifecycle-service';
import { RemoveWorkItemSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(RemoveWorkItemSchema, removeWorkItem, {
  sprintClock: true,
});
