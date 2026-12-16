import type { WorkflowState, WorkItemType } from './constants';

export function resolveRecategorizedState<T extends WorkflowState>(
  currentState: WorkflowState,
  targetWorkflowStates: readonly T[],
): T {
  const targetState =
    targetWorkflowStates.find(({ id }) => id === currentState.id) ??
    targetWorkflowStates.find(
      ({ stateType }) => stateType === currentState.stateType,
    ) ??
    targetWorkflowStates[0];
  if (!targetState) throw new RangeError('The target workflow has no states.');
  return targetState;
}

export function resolveReopenState<T extends WorkflowState>(
  itemType: WorkItemType,
  workflowStates: readonly T[],
): T {
  const reopenSlug = itemType === 'bug' ? 'verification' : 'acceptance';
  const state = workflowStates.find(({ slug }) => slug === reopenSlug);
  if (!state) throw new RangeError(`The workflow has no ${reopenSlug} state.`);
  return state;
}
