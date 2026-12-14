import {
  updateChecklistItem,
  deleteChecklistItem,
} from '@/application/work-items/work-item-service';
import { UpdateChecklistItemSchema } from '@/domain/work-items';
import { childHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const PATCH = childHandler(
  'itemId',
  UpdateChecklistItemSchema,
  updateChecklistItem,
);
export const DELETE = childHandler('itemId', undefined, deleteChecklistItem);
