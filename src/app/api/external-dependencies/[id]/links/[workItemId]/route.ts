export const dynamic = 'force-dynamic';
import {
  organizationDb,
  organizationResponse,
} from '@/app/api/organization/http';
import { readSprintClock } from '@/app/api/work-items/http';
import { readId } from '@/app/api/organization/http';
import { unlinkExternalDependency } from '@/application/dependencies/external-dependency-service';
export function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; workItemId: string }> },
) {
  return organizationResponse(async () => {
    readSprintClock(request);
    const { id, workItemId } = await context.params;
    const externalId = await readId({ params: Promise.resolve({ id }) });
    const itemId = await readId({
      params: Promise.resolve({ id: workItemId }),
    });
    return unlinkExternalDependency(await organizationDb(), externalId, itemId);
  });
}
