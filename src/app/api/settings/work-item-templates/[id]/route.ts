import {
  updateTemplateItem,
  deleteTemplateItem,
} from '@/application/work-items/checklist-template-service';
import { ChecklistTemplateUpdateSchema } from '@/domain/work-items';
import { itemBodyHandler, itemHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const PATCH = itemBodyHandler(
  ChecklistTemplateUpdateSchema,
  updateTemplateItem,
);
export const DELETE = itemHandler(deleteTemplateItem, 'DELETE');
