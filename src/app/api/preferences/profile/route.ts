import { updateProfile } from '@/application/preferences/preferences-service';
import { UpdateProfileSchema } from '@/domain/preferences/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '../../organization/http';

export const dynamic = 'force-dynamic';

export function PATCH(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, UpdateProfileSchema);
    return updateProfile(await organizationDb(), input);
  });
}
