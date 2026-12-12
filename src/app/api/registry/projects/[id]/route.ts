import {
  deleteProject,
  updateProject,
} from '@/application/registry/registry-service';
import { UpdateProjectSchema } from '@/domain/registry/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readId,
  requireNoQuery,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const data = await readBody(request, UpdateProjectSchema);
    return { project: await updateProject(await organizationDb(), id, data) };
  });
}

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    requireNoQuery(request);
    const id = await readId(context);
    return deleteProject(await organizationDb(), id);
  });
}
