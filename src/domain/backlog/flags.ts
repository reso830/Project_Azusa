import { formatLocalDate } from '../calendar/iso-week';
import type { WorkflowState } from '../work-items/constants';
import type { BacklogRowFlags, BacklogSectionKind } from './read-models';

const DAY_MS = 86_400_000;

export function toLocalCalendarDate(
  timestamp: Date | string,
  timeZone: string,
) {
  return formatLocalDate(new Date(timestamp), timeZone).replaceAll('/', '-');
}

function calendarDaysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / DAY_MS;
}

export function computeAgingFlag(
  state: WorkflowState,
  lastStateChangedAt: Date | string | null,
  createdAt: Date | string,
  today: string,
  timeZone: string,
): BacklogRowFlags['aging'] {
  if (state.stateType === 'done') return null;
  const enteredOn = toLocalCalendarDate(
    lastStateChangedAt ?? createdAt,
    timeZone,
  );
  const days = calendarDaysBetween(enteredOn, today);
  if (days < 3) return null;
  return { days, severity: days >= 5 ? 'red' : 'amber', stateName: state.name };
}

export function computeMissedTargetFlag(
  targetDate: string | null,
  currentState: WorkflowState,
  workflowStateOrder: readonly string[],
  targetStateId: string | null,
  today: string,
): BacklogRowFlags['missedTarget'] {
  if (!targetDate || targetDate >= today || currentState.stateType === 'done')
    return null;
  if (!targetStateId) return null;
  const currentPosition = workflowStateOrder.indexOf(currentState.id);
  const targetPosition = workflowStateOrder.indexOf(targetStateId);
  if (currentPosition < 0 || currentPosition >= targetPosition) return null;
  return { targetDate, daysLate: calendarDaysBetween(targetDate, today) };
}

export type BacklogFlagSource = {
  state: WorkflowState;
  isBlocked: boolean;
  blockedReason: string | null;
  lastStateChangedAt: Date | string | null;
  createdAt: Date | string;
  targetDate: string | null;
  workflowStateOrder: readonly string[];
  targetStateId: string | null;
};

export function computeRowFlags(
  item: BacklogFlagSource,
  section: BacklogSectionKind,
  today: string,
  timeZone: string,
): BacklogRowFlags {
  const showAgeAndTarget =
    section === 'current_sprint' || section === 'ended_sprint';
  return {
    isBlocked: item.isBlocked,
    blockedReason: item.isBlocked ? item.blockedReason : null,
    aging: showAgeAndTarget
      ? computeAgingFlag(
          item.state,
          item.lastStateChangedAt,
          item.createdAt,
          today,
          timeZone,
        )
      : null,
    missedTarget: showAgeAndTarget
      ? computeMissedTargetFlag(
          item.targetDate,
          item.state,
          item.workflowStateOrder,
          item.targetStateId,
          today,
        )
      : null,
  };
}
