import {
  deletePiObjective,
  updatePiObjective,
} from '@/application/pi-brief/objective-service';
import { itemBodyHandler } from '@/app/api/work-items/http';
import {
  DeletePiObjectiveSchema,
  UpdatePiObjectiveSchema,
} from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export const PATCH = itemBodyHandler(
  UpdatePiObjectiveSchema,
  updatePiObjective,
);
export const DELETE = itemBodyHandler(
  DeletePiObjectiveSchema,
  deletePiObjective,
);
