'use client';
import Link from 'next/link';
import { TrainsAndCadencePanel } from '../organization/TrainsAndCadencePanel';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';

export function IterationsSection() {
  const { refresh } = useOrganizationContext();
  return (
    <>
      <SettingsHeading title="Iterations">
        Set up the PIs and Sprints for each ART. Change a Team’s Sprint offset
        in{' '}
        <Link href="/settings/organization/arts-and-teams">ARTs and teams</Link>
        . The last Sprint in a PI is its Innovation and Planning (IP) Sprint.
      </SettingsHeading>
      <TrainsAndCadencePanel onMutated={refresh} />
    </>
  );
}
