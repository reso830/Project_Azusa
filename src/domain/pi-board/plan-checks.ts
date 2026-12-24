import { calculateLoad, DEFAULT_LOAD_THRESHOLDS } from '../capacity/load';
import type { PiBoardSprintColumn } from './read-models';
import type { LoadPlanCheckIssue } from '../dependencies';

type Sprint = Pick<
  PiBoardSprintColumn,
  'iterationId' | 'name' | 'plannedSp' | 'forecastSp'
>;
export function evaluateBoardPlanChecks(
  sprints: readonly Sprint[],
): LoadPlanCheckIssue[] {
  const issues: LoadPlanCheckIssue[] = [];
  sprints.forEach(
    (
      { iterationId: sprintId, name: sprintName, plannedSp, forecastSp },
      sprintIndex,
    ) => {
      if (forecastSp === null) return;
      const { band, loadPct } = calculateLoad(plannedSp, forecastSp);
      if (band !== 'amber' && band !== 'red') return;
      const under = band === 'amber';
      const severity = under ? 'underutilized' : 'overloaded';
      const threshold = under
        ? DEFAULT_LOAD_THRESHOLDS.underMax
        : DEFAULT_LOAD_THRESHOLDS.overMin;
      let message =
        sprintName +
        ' is overloaded with ' +
        plannedSp +
        ' SP planned and zero capacity.';
      if (loadPct !== null) {
        const near = under
          ? loadPct >= threshold - 0.5
          : loadPct < threshold + 0.5;
        // Keep the displayed percentage on the correct side even within 0.05 of a threshold.
        const display = near
          ? (under
              ? Math.min(threshold - 0.1, loadPct)
              : Math.max(threshold + 0.1, loadPct)
            ).toFixed(1)
          : Math.round(loadPct);
        message =
          sprintName +
          ' is ' +
          severity +
          ' at ' +
          display +
          '% of capacity (' +
          (under ? 'below ' : 'above ') +
          threshold +
          '%).';
      }
      issues.push({
        kind: 'load',
        sprintId,
        sprintIndex,
        sprintName,
        severity,
        loadPct,
        message,
      });
    },
  );
  return issues;
}
