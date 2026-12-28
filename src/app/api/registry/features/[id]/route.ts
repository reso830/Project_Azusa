import {
  deleteFeature,
  getFeatureDetail,
  updateFeatureWithImpact,
} from '@/application/registry/registry-service';
import {
  DeleteFeatureSchema,
  UpdateFeatureSchema,
} from '@/domain/registry/schemas';
import { itemBodyHandler } from '@/app/api/work-items/http';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readId,
  requireNoQuery,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    requireNoQuery(request);
    const id = await readId(context);
    return { feature: await getFeatureDetail(await organizationDb(), id) };
  });
}

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const data = await readBody(request, UpdateFeatureSchema);
    return updateFeatureWithImpact(await organizationDb(), id, data);
  });
}

export const DELETE = itemBodyHandler(DeleteFeatureSchema, deleteFeature, {
  optional: true,
});
