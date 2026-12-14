import { renameTag, deleteTag } from '@/application/work-items/tag-service';
import { TagRenameSchema } from '@/domain/work-items';
import { itemBodyHandler, itemHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const PATCH = itemBodyHandler(TagRenameSchema, renameTag);
export const DELETE = itemHandler(deleteTag, 'DELETE');
