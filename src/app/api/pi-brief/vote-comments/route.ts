import { addVoteComment } from '@/application/pi-brief/confidence-vote-service';
import { bodyHandler } from '@/app/api/work-items/http';
import { CreateVoteCommentSchema } from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export const POST = bodyHandler(CreateVoteCommentSchema, addVoteComment, 201);
