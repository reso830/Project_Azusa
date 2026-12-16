import { z } from 'zod';
import { getWorkItemDraftOptions } from '@/application/work-items/work-item-read-service';
import { queryHandler } from '../http';

export const dynamic = 'force-dynamic';

export const GET = queryHandler(
  z.strictObject({ teamId: z.uuidv4() }),
  (db, { teamId }) => getWorkItemDraftOptions(db, teamId),
);
