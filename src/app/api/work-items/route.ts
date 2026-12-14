import {
  listWorkItems,
  createWorkItem,
} from '@/application/work-items/work-item-service';
import {
  CreateWorkItemSchema,
  ListWorkItemsQuerySchema,
} from '@/domain/work-items';
import { bodyHandler, queryHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const GET = queryHandler(ListWorkItemsQuerySchema, listWorkItems);
export const POST = bodyHandler(CreateWorkItemSchema, createWorkItem, 201);
