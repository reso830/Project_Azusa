import { TeamPiBoardWorkspace } from '@/ui/pi-board/TeamPiBoardWorkspace';
import { ErrorAlertBanner } from '@/ui/shell/ErrorAlertBanner';
import { getPageHealth } from '@/ui/shell/page-health';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Team PI board · Azusa' };
export default async function Page() {
  return (
    <>
      <ErrorAlertBanner health={await getPageHealth()} />
      <TeamPiBoardWorkspace />
    </>
  );
}
