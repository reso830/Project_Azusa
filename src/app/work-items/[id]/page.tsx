import { WorkItemPageClient } from '@/ui/work-items/WorkItemPageClient';

export const metadata = { title: 'Work item · Azusa' };

export default async function WorkItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ copyOf?: string | string[] }>;
}) {
  const { id } = await params;
  const { copyOf } = await searchParams;
  return (
    <WorkItemPageClient
      key={id}
      workItemId={id}
      copyOf={typeof copyOf === 'string' ? copyOf : undefined}
    />
  );
}
