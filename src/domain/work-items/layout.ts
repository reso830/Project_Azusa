import type {
  CATEGORY_KINDS,
  CATEGORY_SEMANTIC_ROLES,
} from '../categories/rules';
import type { WorkItemLayout, WorkItemType } from './constants';

type SemanticRole = (typeof CATEGORY_SEMANTIC_ROLES)[number];

export interface WorkItemCategory {
  readonly kind: (typeof CATEGORY_KINDS)[number];
  readonly semanticRole: SemanticRole | null;
}

const layoutsByRole = {
  feature: 'full_story',
  standard: 'light_story',
  maintenance_bugs: 'bug',
} as const satisfies Record<SemanticRole, WorkItemLayout>;

export function deriveWorkItemTypeFromCategory(
  category: WorkItemCategory,
): WorkItemType {
  if (category.kind !== 'development' || category.semanticRole === null) {
    throw new RangeError(
      'A work item requires a development category with a semantic role.',
    );
  }
  return category.semanticRole === 'maintenance_bugs' ? 'bug' : 'story';
}

export function deriveWorkItemLayout(
  itemType: WorkItemType,
  semanticRole: SemanticRole | null,
): WorkItemLayout {
  if (
    semanticRole === null ||
    (itemType === 'bug') !== (semanticRole === 'maintenance_bugs')
  ) {
    throw new RangeError('The category does not match the work item type.');
  }
  return layoutsByRole[semanticRole];
}

export function getCloseActionLabel(
  layout: WorkItemLayout,
  categoryShortLabel: string,
): string {
  if (layout === 'bug') return 'Close bug';
  if (layout === 'full_story') return 'Close story';
  return `Close ${categoryShortLabel.trim().toLowerCase()}`;
}
