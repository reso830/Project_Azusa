import { PlaceholderScreen } from '../../ui/shell/PlaceholderScreen';
import { getDestinationByHref } from '../../ui/shell/nav-config';
import { getPageHealth } from '../../ui/shell/page-health';
export const metadata = { title: 'Team PI brief · Azusa' };
export const dynamic = 'force-dynamic';
export default async function Page() {
  return (
    <PlaceholderScreen
      key="pi-brief"
      destination={getDestinationByHref('/pi-brief')}
      health={await getPageHealth()}
    />
  );
}
