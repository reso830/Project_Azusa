import { TeamBacklogWorkspace } from '@/ui/backlog/TeamBacklogWorkspace';
export const metadata = { title: 'Team backlog · Azusa' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return <TeamBacklogWorkspace />;
}
