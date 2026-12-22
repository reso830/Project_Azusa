export const dynamic = 'force-dynamic';
import { itemHandler } from '@/app/api/work-items/http';
import { getFeaturePage } from '@/application/registry/registry-service';
export const GET = itemHandler(getFeaturePage, 'GET', true);
