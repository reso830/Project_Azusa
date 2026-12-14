import { addComment } from '@/application/work-items/work-item-service';
import { CreateCommentSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(CreateCommentSchema, addComment, {
  status: 201,
});
