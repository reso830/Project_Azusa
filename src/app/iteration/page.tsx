import { PlaceholderScreen } from '../../ui/shell/PlaceholderScreen';
import { getDestinationByHref } from '../../ui/shell/nav-config';
import { getPageHealth } from '../../ui/shell/page-health';
export const metadata = { title: 'Iteration board · Azusa' };
export const dynamic = 'force-dynamic';
export default async function Page() {
  return (
    <PlaceholderScreen
      key="iteration"
      destination={getDestinationByHref('/iteration')}
      health={await getPageHealth()}
    />
  );
}
