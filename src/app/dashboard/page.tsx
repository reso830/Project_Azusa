import { PlaceholderScreen } from '../../ui/shell/PlaceholderScreen';
import { getDestinationByHref } from '../../ui/shell/nav-config';
import { getPageHealth } from '../../ui/shell/page-health';
export const metadata = { title: 'Team dashboard · Azusa' };
export const dynamic = 'force-dynamic';
export default async function Page() {
  return (
    <PlaceholderScreen
      key="dashboard"
      destination={getDestinationByHref('/dashboard')}
      health={await getPageHealth()}
    />
  );
}
