import { z } from 'zod';
import { moveBacklogItem } from '@/application/backlog/backlog-service';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export const POST = (request: Request) =>
  organizationResponse(async () => {
    const body = await readBody(request, z.unknown());
    return moveBacklogItem(await organizationDb(), body);
  });
