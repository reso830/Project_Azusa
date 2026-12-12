import { updateLatestEstimateRevision } from '@/application/registry/registry-service';
import { UpdateEstimateRevisionSchema } from '@/domain/registry/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readId,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; revisionId: string }> },
) {
  return organizationResponse(async () => {
    const { id, revisionId } = await context.params;
    const revision = await readId({
      params: Promise.resolve({ id: revisionId }),
    });
    const data = await readBody(request, UpdateEstimateRevisionSchema);
    return updateLatestEstimateRevision(
      await organizationDb(),
      id,
      revision,
      data,
    );
  });
}
