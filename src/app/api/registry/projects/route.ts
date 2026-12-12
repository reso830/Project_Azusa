import { createProject } from '@/application/registry/registry-service';
import { CreateProjectSchema } from '@/domain/registry/schemas';
import {
  organizationDb,
  organizationResponse,
  readBody,
} from '@/app/api/organization/http';

export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return organizationResponse(async () => {
    const data = await readBody(request, CreateProjectSchema);
    return { project: await createProject(await organizationDb(), data) };
  }, 201);
}
