'use client';
import { TeamsAndMembersPanel } from '../organization/TeamsAndMembersPanel';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';

export function ArtsAndTeamsSection() {
  const { refresh } = useOrganizationContext();
  return (
    <>
      <SettingsHeading title="ARTs and teams">
        Set up your ARTs, their Teams, and the people on each Team. A person’s
        role, FTE, and Location stay with them if they move to another Team.
      </SettingsHeading>
      <TeamsAndMembersPanel onMutated={refresh} />
    </>
  );
}
