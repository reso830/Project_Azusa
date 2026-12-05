import { z } from 'zod';
import { updatePi, deletePi } from '@/application/organization/cadence-service';
import { UpdatePiSchema } from '@/domain/organization/schemas';
import {
  organizationDb,
  organizationResponse,
  readId,
  type OrganizationRouteContext,
  readBody,
  readQuery,
} from '../../http';

export function PATCH(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const input = await readBody(request, UpdatePiSchema);
    return updatePi(await organizationDb(), id, input);
  });
}

export function DELETE(request: Request, context: OrganizationRouteContext) {
  return organizationResponse(async () => {
    const id = await readId(context);
    const { confirm } = readQuery(
      request,
      z.strictObject({ confirm: z.literal('true').optional() }),
    );
    return deletePi(await organizationDb(), id, {
      confirm: confirm === 'true',
    });
  });
}
