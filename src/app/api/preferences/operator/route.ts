import {
  setLocalOperator,
  unlinkLocalOperator,
} from '@/application/preferences/preferences-service';
import {
  SetLocalOperatorSchema,
  UnlinkLocalOperatorSchema,
} from '@/domain/preferences/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '../../organization/http';

export const dynamic = 'force-dynamic';

export function PUT(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, SetLocalOperatorSchema);
    return setLocalOperator(await organizationDb(), input);
  });
}

export function DELETE(request: Request) {
  return organizationResponse(async () => {
    const input = await readBody(request, UnlinkLocalOperatorSchema);
    return unlinkLocalOperator(await organizationDb(), input);
  });
}
