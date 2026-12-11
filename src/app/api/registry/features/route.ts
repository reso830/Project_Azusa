import { createFeature } from '@/application/registry/registry-service';
import { CreateFeatureSchema } from '@/domain/registry/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const data = await readBody(request, CreateFeatureSchema);
    return { feature: await createFeature(await organizationDb(), data) };
  }, 201);
}
