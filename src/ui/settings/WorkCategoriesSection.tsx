'use client';
import { CategoriesAndAllocationPanel } from '../organization/CategoriesAndAllocationPanel';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';

export function WorkCategoriesSection() {
  const { refresh } = useOrganizationContext();
  return (
    <>
      <SettingsHeading title="Work categories">
        Development categories split capacity by percentage and must total 100%.
        Overhead categories are set aside as hours per person.
      </SettingsHeading>
      <CategoriesAndAllocationPanel catalogOnly onMutated={refresh} />
    </>
  );
}
