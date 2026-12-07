import { z } from 'zod';
import {
  getTeamDefaults,
  updateTeamDefaults,
} from '@/application/settings/team-defaults-service';
import { UpdateTeamDefaultsSchema } from '@/domain/settings/schemas';
import {
  localApiResponse,
  organizationDb,
  readBody,
  readQuery,
} from '@/app/api/organization/http';

const teamQuery = z.strictObject({ teamId: z.uuidv4() });

export function GET(request: Request) {
  return localApiResponse(async () => {
    const { teamId } = readQuery(request, teamQuery);
    return getTeamDefaults(await organizationDb(), teamId);
  });
}

export function PATCH(request: Request) {
  return localApiResponse(async () => {
    const input = await readBody(request, UpdateTeamDefaultsSchema);
    return updateTeamDefaults(await organizationDb(), input);
  });
}
