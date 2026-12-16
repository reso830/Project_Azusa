import { z } from 'zod';
import { WorkItemsLookupWorkspace } from '@/ui/work-items/WorkItemsLookupWorkspace';

export const metadata = { title: 'Work items · Azusa' };

export default async function WorkItemsPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string | string[] }>;
}) {
  const { projectId } = await searchParams;
  const project = z.uuidv4().safeParse(projectId);
  return (
    <WorkItemsLookupWorkspace
      key={project.success ? project.data : ''}
      projectId={project.success ? project.data : ''}
    />
  );
}
