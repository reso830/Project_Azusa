import {
  updateReproStep,
  deleteReproStep,
} from '@/application/work-items/work-item-service';
import { UpdateReproStepSchema } from '@/domain/work-items';
import { childHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const PATCH = childHandler(
  'stepId',
  UpdateReproStepSchema,
  updateReproStep,
);
export const DELETE = childHandler('stepId', undefined, deleteReproStep);
