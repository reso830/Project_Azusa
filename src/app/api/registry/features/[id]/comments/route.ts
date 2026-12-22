export const dynamic = 'force-dynamic';
import { itemBodyHandler } from '@/app/api/work-items/http';
import { CreateFeatureCommentSchema } from '@/domain/registry/schemas';
import { addFeatureComment } from '@/application/registry/registry-service';
export const POST = itemBodyHandler(
  CreateFeatureCommentSchema,
  addFeatureComment,
  { status: 201 },
);
