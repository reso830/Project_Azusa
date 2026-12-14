import { undoDuplicateWorkItem } from '@/application/work-items/work-item-lifecycle-service';
import { itemHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const POST = itemHandler(undoDuplicateWorkItem, 'POST');
