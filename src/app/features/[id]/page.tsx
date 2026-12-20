import { FeaturePageWorkspace } from '@/ui/features/FeaturePageWorkspace';
export const metadata = { title: 'Feature · Azusa' };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <FeaturePageWorkspace key={id} id={id} />;
}
