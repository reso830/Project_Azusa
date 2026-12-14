import {
  addReproStep,
  reorderReproSteps,
} from '@/application/work-items/work-item-service';
import { CreateReproStepSchema, ReorderIdsSchema } from '@/domain/work-items';
import { itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemBodyHandler(CreateReproStepSchema, addReproStep, {
  status: 201,
});
export const PUT = itemBodyHandler(ReorderIdsSchema, reorderReproSteps);
