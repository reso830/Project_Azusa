import { addFeatureEstimateRevision } from '@/application/registry/registry-service';
import { CreateEstimateRevisionSchema } from '@/domain/registry/schemas';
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
    const data = await readBody(request, CreateEstimateRevisionSchema);
    return addFeatureEstimateRevision(await organizationDb(), id, data);
  }, 201);
}
