import type { WorkItemLayout } from './constants';

export const CHECKLIST_KINDS = ['ac', 'dor', 'dod'] as const;
export const TEMPLATE_CHECKLIST_KINDS = ['dor', 'dod'] as const;
export const CHECKLIST_STATUSES = ['not_done', 'done', 'na'] as const;

export type ChecklistKind = (typeof CHECKLIST_KINDS)[number];
export type TemplateChecklistKind = (typeof TEMPLATE_CHECKLIST_KINDS)[number];
export type ChecklistStatus = (typeof CHECKLIST_STATUSES)[number];
export type ChecklistSource = 'template' | 'custom';

const nextStatus = { not_done: 'done', done: 'na', na: 'not_done' } as const;
const visibleKinds: Record<WorkItemLayout, readonly ChecklistKind[]> = {
  full_story: CHECKLIST_KINDS,
  light_story: ['ac', 'dod'],
  bug: TEMPLATE_CHECKLIST_KINDS,
};

export function cycleChecklistStatus(status: ChecklistStatus): ChecklistStatus {
  return nextStatus[status];
}

export function getVisibleChecklistKinds(
  layout: WorkItemLayout,
): readonly ChecklistKind[] {
  return visibleKinds[layout];
}

export function computeChecklistProgress(
  items: readonly { status: ChecklistStatus }[],
) {
  let completed = 0;
  let applicable = 0;
  for (const { status } of items) {
    if (status !== 'na') applicable++;
    if (status === 'done') completed++;
  }
  return { completed, applicable };
}

export function findIncompleteCloseItems<
  T extends { checklistKind: ChecklistKind; status: ChecklistStatus },
>(layout: WorkItemLayout, items: readonly T[]): T[] {
  return items.filter(
    ({ checklistKind, status }) =>
      status === 'not_done' &&
      (checklistKind === 'dod' || (checklistKind === 'ac' && layout !== 'bug')),
  );
}
