import { addChecklistItem } from '@/application/work-items/work-item-service';
import { CreateChecklistItemSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(
  CreateChecklistItemSchema,
  addChecklistItem,
  { status: 201 },
);
