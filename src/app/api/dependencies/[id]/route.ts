export const dynamic = 'force-dynamic';
import { itemBodyHandler, itemHandler } from '@/app/api/work-items/http';
import { UpdateInternalDependencySchema } from '@/domain/dependencies';
import {
  updateInternalDependency,
  deleteInternalDependency,
} from '@/application/dependencies/dependency-service';
export const PATCH = itemBodyHandler(
  UpdateInternalDependencySchema,
  updateInternalDependency,
  { sprintClock: true },
);
export const DELETE = itemHandler(deleteInternalDependency, 'DELETE', true);
