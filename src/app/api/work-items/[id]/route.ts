import {
  getWorkItemDetail,
  updateWorkItem,
} from '@/application/work-items/work-item-service';
import { deleteWorkItem } from '@/application/work-items/work-item-lifecycle-service';
import { itemHandler, itemBodyHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const GET = itemHandler(getWorkItemDetail);
export const PATCH = itemBodyHandler(z.unknown(), updateWorkItem);
export const DELETE = itemHandler(deleteWorkItem, 'DELETE');
import { z } from 'zod';
