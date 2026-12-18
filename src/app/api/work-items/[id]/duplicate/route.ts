import { duplicateWorkItem } from '@/application/work-items/work-item-lifecycle-service';
import { DuplicateWorkItemSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(
  DuplicateWorkItemSchema,
  duplicateWorkItem,
  { status: 201, sprintClock: true },
);
