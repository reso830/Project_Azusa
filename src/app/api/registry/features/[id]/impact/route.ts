export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
  readQuery,
  readId,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';
import { FeatureImpactQuerySchema } from '@/domain/registry/schemas';
import { previewFeatureChangeImpact } from '@/application/registry/registry-service';
export function GET(request: Request, ctx: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(ctx);
    const query = readQuery(request, FeatureImpactQuerySchema);
    return previewFeatureChangeImpact(await organizationDb(), id, query);
  });
}
