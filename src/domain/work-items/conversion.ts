import { createHash } from 'node:crypto';
import type {
  ChecklistKind,
  ChecklistSource,
  ChecklistStatus,
} from './checklists';
import type {
  BugEnvironment,
  BugRootCauseType,
  BugSeverity,
  WorkflowState,
  WorkItemType,
} from './constants';
import {
  deriveWorkItemLayout,
  deriveWorkItemTypeFromCategory,
  type WorkItemCategory,
} from './layout';
import { resolveRecategorizedState } from './workflow-rules';

export interface UserStoryFields {
  asA?: string | null;
  iWant?: string | null;
  soThat?: string | null;
}

export interface BugFields {
  severity?: BugSeverity | null;
  environment?: BugEnvironment | null;
  version?: string | null;
  deviceOs?: string | null;
  expectedResult?: string | null;
  actualResult?: string | null;
  rootCauseType?: BugRootCauseType | null;
  rootCause?: string | null;
}

interface ConversionItem {
  readonly id: string;
  readonly mutationVersion: number;
  readonly itemType: WorkItemType;
  readonly state: WorkflowState | null;
  readonly userStory?: UserStoryFields | null;
  readonly bug?: BugFields | null;
}

interface ConversionChecklistItem {
  readonly checklistKind: ChecklistKind;
  readonly label: string;
  readonly status: ChecklistStatus;
  readonly source: ChecklistSource;
  readonly sortOrder: number;
}

interface ConversionReproStep {
  readonly stepText: string;
  readonly sortOrder: number;
}

export interface DroppedFieldsSnapshot {
  readonly userStory?: Readonly<UserStoryFields>;
  readonly bug?: Readonly<BugFields>;
  readonly reproSteps?: readonly ConversionReproStep[];
  readonly acceptanceCriteria?: readonly ConversionChecklistItem[];
  readonly readinessChecklist?: readonly ConversionChecklistItem[];
  readonly doneChecklist?: readonly ConversionChecklistItem[];
}

const userStoryFields = ['asA', 'iWant', 'soThat'] as const;
const bugFields = [
  'severity',
  'environment',
  'version',
  'deviceOs',
  'expectedResult',
  'actualResult',
  'rootCauseType',
  'rootCause',
] as const;

function pickNonblankFields<
  T extends { [K in keyof T]: string | null | undefined },
>(
  source: T | null | undefined,
  fields: readonly (keyof T)[],
): Readonly<Partial<T>> | undefined {
  if (!source) return undefined;
  const snapshot: Partial<T> = {};
  for (const field of fields) {
    const value = source[field];
    if (typeof value === 'string' && value.trim()) snapshot[field] = value;
  }
  return Object.keys(snapshot).length ? Object.freeze(snapshot) : undefined;
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function buildDroppedFieldsSnapshot(
  item: Pick<ConversionItem, 'itemType' | 'userStory' | 'bug'>,
  reproSteps: readonly ConversionReproStep[],
  checklistItems: readonly ConversionChecklistItem[],
): DroppedFieldsSnapshot {
  const userStory =
    item.itemType === 'story'
      ? pickNonblankFields(item.userStory, userStoryFields)
      : undefined;
  const bug =
    item.itemType === 'bug'
      ? pickNonblankFields(item.bug, bugFields)
      : undefined;
  const steps =
    item.itemType === 'bug'
      ? reproSteps
          .filter(({ stepText }) => stepText.trim())
          .map(({ stepText, sortOrder }) =>
            Object.freeze({ stepText, sortOrder }),
          )
          .sort(
            (left, right) =>
              left.sortOrder - right.sortOrder ||
              compareText(left.stepText, right.stepText),
          )
      : [];

  function snapshotChecklist(
    kind: ChecklistKind,
  ): readonly ConversionChecklistItem[] {
    return Object.freeze(
      checklistItems
        .filter(
          ({ checklistKind, source, status }) =>
            checklistKind === kind &&
            (kind === 'ac' || source === 'custom' || status !== 'not_done'),
        )
        .map(({ checklistKind, label, status, source, sortOrder }) =>
          Object.freeze({ checklistKind, label, status, source, sortOrder }),
        )
        .sort(
          (left, right) =>
            left.sortOrder - right.sortOrder ||
            compareText(left.label, right.label) ||
            compareText(left.status, right.status) ||
            compareText(left.source, right.source),
        ),
    );
  }

  const acceptanceCriteria =
    item.itemType === 'story' ? snapshotChecklist('ac') : [];
  const readinessChecklist = snapshotChecklist('dor');
  const doneChecklist = snapshotChecklist('dod');
  return Object.freeze({
    ...(userStory && { userStory }),
    ...(bug && { bug }),
    ...(steps.length > 0 && { reproSteps: Object.freeze(steps) }),
    ...(acceptanceCriteria.length > 0 && { acceptanceCriteria }),
    ...(readinessChecklist.length > 0 && { readinessChecklist }),
    ...(doneChecklist.length > 0 && { doneChecklist }),
  });
}

const contentLabels = {
  userStory: 'User Story',
  bug: 'Bug report',
  reproSteps: 'Steps to reproduce',
  acceptanceCriteria: 'Acceptance Criteria',
  readinessChecklist: 'Definition of Ready',
  doneChecklist: 'Definition of Done',
} as const satisfies Record<keyof DroppedFieldsSnapshot, string>;

const keptFields = Object.freeze([
  'ID',
  'Work Item Key',
  'Title',
  'Description',
  'Project',
  'Team',
  'Feature',
  'Owner',
  'PI',
  'Sprint',
  'Story Points',
  'Commitment designation',
  'Stretch reason',
  'Target date',
  'Milestone',
  'Blocked flag and reason',
  'Tags',
  'Discussion',
  'Related item',
  'History',
]);

export function buildChangeTypePreview(
  item: ConversionItem,
  reproSteps: readonly ConversionReproStep[],
  checklistItems: readonly ConversionChecklistItem[],
  targetCategory: WorkItemCategory & { readonly id: string },
  targetWorkflowStates: readonly WorkflowState[],
) {
  if (item.state === null)
    throw new RangeError('Restore the work item before changing its type.');
  const targetItemType = deriveWorkItemTypeFromCategory(targetCategory);
  if (targetItemType === item.itemType)
    throw new RangeError('Choose a category for a different work item type.');

  const targetCategoryId = targetCategory.id;
  const targetLayout = deriveWorkItemLayout(
    targetItemType,
    targetCategory.semanticRole,
  );
  const toState = resolveRecategorizedState(item.state, targetWorkflowStates);
  const droppedSnapshot = buildDroppedFieldsSnapshot(
    item,
    reproSteps,
    checklistItems,
  );
  const droppedFields = (
    Object.keys(contentLabels) as (keyof DroppedFieldsSnapshot)[]
  ).flatMap((field) => {
    const content = droppedSnapshot[field];
    if (!content) return [];
    return [
      {
        field,
        label: contentLabels[field],
        content,
        ...(Array.isArray(content) && { count: content.length }),
      },
    ];
  });

  const confirmationToken = createHash('sha256')
    .update(
      JSON.stringify({
        workItemId: item.id,
        mutationVersion: item.mutationVersion,
        targetCategoryId,
        targetItemType,
        targetLayout,
        fromStateId: item.state.id,
        toStateId: toState.id,
        droppedSnapshot,
      }),
    )
    .digest('hex');

  return {
    targetCategoryId,
    targetItemType,
    targetLayout,
    keptFields,
    droppedFields,
    stateMapping: { fromState: item.state, toState },
    confirmationToken,
  };
}
