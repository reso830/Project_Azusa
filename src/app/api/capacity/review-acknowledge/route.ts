import { acknowledgeGeneralWorkReview } from '@/application/capacity/capacity-service';
import { CapacityViewQuerySchema } from '@/domain/capacity/schemas';
import {
  localApiResponse,
  organizationDb,
  readBody,
} from '@/app/api/organization/http';

export function POST(request: Request) {
  return localApiResponse(async () => {
    const input = await readBody(request, CapacityViewQuerySchema);
    return acknowledgeGeneralWorkReview(await organizationDb(), input);
  });
}
