export const dynamic = 'force-dynamic';
import { itemBodyHandler } from '@/app/api/work-items/http';
import {
  DeleteInternalDependencySchema,
  UpdateInternalDependencySchema,
} from '@/domain/dependencies';
import {
  updateInternalDependency,
  deleteInternalDependency,
} from '@/application/dependencies/dependency-service';
export const PATCH = itemBodyHandler(
  UpdateInternalDependencySchema,
  updateInternalDependency,
  { sprintClock: true },
);
export const DELETE = itemBodyHandler(
  DeleteInternalDependencySchema,
  deleteInternalDependency,
  { sprintClock: true },
);
