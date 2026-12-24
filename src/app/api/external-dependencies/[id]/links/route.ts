export const dynamic = 'force-dynamic';
import { itemBodyHandler } from '@/app/api/work-items/http';
import { LinkExternalDependencySchema } from '@/domain/dependencies';
import { linkExternalDependency } from '@/application/dependencies/external-dependency-service';
export const POST = itemBodyHandler(
  LinkExternalDependencySchema,
  linkExternalDependency,
  { sprintClock: true, status: 201 },
);
