import {
  listWorkItems,
  createWorkItem,
} from '@/application/work-items/work-item-service';
import {
  CreateWorkItemSchema,
  ListWorkItemsQuerySchema,
} from '@/domain/work-items';
import {
  queryHandler,
  readSprintClock,
  sprintClockQuery,
} from '@/app/api/work-items/http';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export const GET = queryHandler(ListWorkItemsQuerySchema, listWorkItems);
export const POST = (request: Request) =>
  organizationResponse(async () => {
    const options = readSprintClock(request);
    const body = await readBody(
      request,
      CreateWorkItemSchema,
      sprintClockQuery,
    );
    return createWorkItem(await organizationDb(), body, options);
  }, 201);
