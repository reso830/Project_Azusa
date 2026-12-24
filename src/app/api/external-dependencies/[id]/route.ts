export const dynamic = 'force-dynamic';
import { itemBodyHandler } from '@/app/api/work-items/http';
import {
  UpdateExternalDependencySchema,
  DeleteExternalDependencySchema,
} from '@/domain/dependencies';
import {
  updateExternalDependency,
  deleteExternalDependency,
} from '@/application/dependencies/external-dependency-service';
export const PATCH = itemBodyHandler(
  UpdateExternalDependencySchema,
  updateExternalDependency,
  { sprintClock: true },
);
export const DELETE = itemBodyHandler(
  DeleteExternalDependencySchema,
  deleteExternalDependency,
  { sprintClock: true },
);
