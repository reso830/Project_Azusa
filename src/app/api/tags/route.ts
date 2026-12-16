import { listTags, createTag } from '@/application/work-items/tag-service';
import { TagCreateSchema } from '@/domain/work-items';
import { bodyHandler, queryHandler } from '@/app/api/work-items/http';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export const GET = queryHandler(
  z.strictObject({ q: z.string().trim().optional() }),
  (db, { q }) => listTags(db, q),
);
export const POST = bodyHandler(TagCreateSchema, createTag, 201);
