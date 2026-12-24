export const dynamic = 'force-dynamic';
import { itemBodyHandler } from '@/app/api/work-items/http';
import { MoveExternalDependencySprintSchema } from '@/domain/dependencies';
import { moveExternalDependencySprint } from '@/application/dependencies/external-dependency-service';
export const POST = itemBodyHandler(
  MoveExternalDependencySprintSchema,
  moveExternalDependencySprint,
  { sprintClock: true, status: 200 },
);
