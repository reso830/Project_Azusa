import { detachTag } from '@/application/work-items/work-item-service';
import { childHandler } from '@/app/api/work-items/http';

export const dynamic = 'force-dynamic';

export const DELETE = childHandler('tagId', undefined, detachTag);
