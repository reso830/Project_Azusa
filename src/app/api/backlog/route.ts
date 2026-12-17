import { z } from 'zod';
import { readTeamBacklog } from '@/application/backlog/backlog-service';
import {
  organizationDb,
  organizationResponse,
  readQuery,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  organizationResponse(async () => {
    const query = readQuery(request, z.record(z.string(), z.string()));
    return readTeamBacklog(await organizationDb(), query);
  });
