import { moveProjectFeatures } from '@/application/registry/registry-service';
import { MoveProjectFeaturesSchema } from '@/domain/registry/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readId,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function POST(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const data = await readBody(request, MoveProjectFeaturesSchema);
    return moveProjectFeatures(await organizationDb(), id, data);
  });
}
