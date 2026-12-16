import { attachTag } from '@/application/work-items/work-item-service';
import { AttachTagSchema } from '@/domain/work-items';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readId,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: OrganizationRouteContext,
) {
  let attached = false;
  const response = await organizationResponse(async () => {
    const id = await readId(context);
    const body = await readBody(request, AttachTagSchema);
    const result = await attachTag(await organizationDb(), id, body);
    attached = result.attached;
    return result.tag;
  });
  return attached && response.ok
    ? new Response(response.body, { status: 201, headers: response.headers })
    : response;
}
