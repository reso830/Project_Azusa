import {
  getWorkItemDetail,
  updateWorkItem,
} from '@/application/work-items/work-item-service';
import { deleteWorkItem } from '@/application/work-items/work-item-lifecycle-service';
import { DeleteWorkItemSchema } from '@/domain/work-items';
import {
  itemBodyHandler,
  readSprintClock,
  sprintClockQuery,
} from '@/app/api/work-items/http';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readId,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export const GET = (request: Request, context: OrganizationRouteContext) =>
  organizationResponse(async () => {
    const options = readSprintClock(request);
    return getWorkItemDetail(
      await organizationDb(),
      await readId(context),
      options,
    );
  });
export const PATCH = (request: Request, context: OrganizationRouteContext) =>
  organizationResponse(async () => {
    const options = readSprintClock(request);
    const id = await readId(context);
    const body = await readBody(request, z.unknown(), sprintClockQuery);
    return updateWorkItem(await organizationDb(), id, body, options);
  });
export const DELETE = itemBodyHandler(DeleteWorkItemSchema, deleteWorkItem, {
  optional: true,
});
import { z } from 'zod';
