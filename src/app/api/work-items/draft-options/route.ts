import { z } from 'zod';
import { getWorkItemDraftOptions } from '@/application/work-items/work-item-read-service';
import { sprintClockQuery, viewerTimezone } from '../http';
import {
  organizationDb,
  organizationResponse,
  readQuery,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  organizationResponse(async () => {
    const { teamId, tz } = readQuery(
      request,
      sprintClockQuery.extend({ teamId: z.uuidv4() }),
    );
    return getWorkItemDraftOptions(await organizationDb(), teamId, {
      tz: viewerTimezone(request, tz),
    });
  });
