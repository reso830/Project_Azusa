import { getRegistryView } from '@/application/registry/registry-service';
import { RegistryQuerySchema } from '@/domain/registry/schemas';
import {
  organizationDb,
  organizationResponse,
  readQuery,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return organizationResponse(async () => {
    const query = readQuery(request, RegistryQuerySchema);
    return getRegistryView(await organizationDb(), query);
  });
}
