import { PlaceholderScreen } from '../../ui/shell/PlaceholderScreen';
import { getDestinationByHref } from '../../ui/shell/nav-config';
import { getPageHealth } from '../../ui/shell/page-health';
export const metadata = { title: 'Team backlog · Azusa' };
export const dynamic = 'force-dynamic';
export default async function Page() {
  return (
    <PlaceholderScreen
      key="backlog"
      destination={getDestinationByHref('/backlog')}
      health={await getPageHealth()}
    />
  );
}
