import {
  getPreferencesState,
  updatePreferences,
} from '@/application/preferences/preferences-service';
import { UpdatePreferencesSchema } from '@/domain/preferences/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
  requireNoQuery,
} from '../organization/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return organizationResponse(async () => {
    requireNoQuery(request);
    return getPreferencesState(await organizationDb());
  });
}

export function PATCH(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, UpdatePreferencesSchema);
    return updatePreferences(await organizationDb(), input);
  });
}
