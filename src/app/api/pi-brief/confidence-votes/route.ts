import { recordConfidenceVote } from '@/application/pi-brief/confidence-vote-service';
import { bodyHandler } from '@/app/api/work-items/http';
import { RecordConfidenceVoteSchema } from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export const POST = bodyHandler(
  RecordConfidenceVoteSchema,
  recordConfidenceVote,
  201,
);
