'use client';
import Link from 'next/link';
import { CategoriesAndAllocationPanel } from '../organization/CategoriesAndAllocationPanel';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';

export function WorkCategoriesSection() {
  const { refresh } = useOrganizationContext();
  return (
    <>
      <SettingsHeading title="Work categories">
        Every work item has a category. Development categories split capacity by
        percentage and must total 100%. Overhead categories are set aside as
        hours per person.
        <br />
        Teams can change the percentages for a PI in the{' '}
        <Link href="/capacity">Capacity planner</Link>.
      </SettingsHeading>
      <CategoriesAndAllocationPanel catalogOnly onMutated={refresh} />
    </>
  );
}
