import { mergeTag } from '@/application/work-items/tag-service';
import { TagMergeSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(TagMergeSchema, mergeTag);
