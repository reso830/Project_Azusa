import {
  getTeamTemplates,
  createTemplateItem,
  reorderTemplateItems,
} from '@/application/work-items/checklist-template-service';
import {
  ChecklistTemplateCreateSchema,
  ChecklistTemplateReorderSchema,
} from '@/domain/work-items';
import { bodyHandler, queryHandler } from '@/app/api/work-items/http';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export const GET = queryHandler(
  z.strictObject({ teamId: z.uuidv4() }),
  (db, { teamId }) => getTeamTemplates(db, teamId),
);
export const POST = bodyHandler(
  ChecklistTemplateCreateSchema,
  createTemplateItem,
  201,
);
export const PUT = bodyHandler(
  ChecklistTemplateReorderSchema,
  reorderTemplateItems,
);
