import { createPiObjective } from '@/application/pi-brief/objective-service';
import { bodyHandler } from '@/app/api/work-items/http';
import { CreatePiObjectiveSchema } from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export const POST = bodyHandler(
  CreatePiObjectiveSchema,
  createPiObjective,
  201,
);
