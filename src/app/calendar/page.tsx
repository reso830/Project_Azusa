import { Suspense } from 'react';
import { TeamCalendarWorkspace } from '../../ui/calendar/TeamCalendarWorkspace';

export const metadata = { title: 'Team calendar · Azusa' };
export const dynamic = 'force-dynamic';

export default function Page() {
  return (
    <Suspense fallback={<p>Loading calendar…</p>}>
      <TeamCalendarWorkspace />
    </Suspense>
  );
}
