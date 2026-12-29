import {
  deriveLandingSprintIdAcrossArt,
  deriveUndatedLandingSprintId,
  evaluateExternalSprintTiming,
} from '@/domain/dependencies';
import { computeTeamIterationSchedule } from '@/domain/organization/cadence';
import { useOrganizationContext } from '../shell/OrganizationContext';
import type { Direction, Endpoint, ExternalRecord } from './types';

export const timingPills = {
  late: ['Late', 'red'],
  same_sprint: ['Same Sprint', 'amber'],
  on_time: ['On time', 'green'],
  not_evaluable: ['Not evaluable', 'muted'],
  arrived: ['Arrived', 'green'],
} as const;
type Status = keyof typeof timingPills;
const worstFirst = Object.keys(timingPills) as Status[];

type Link = {
  trainId: string;
  direction: Direction;
  date: string;
  items: readonly Endpoint[];
  record?: ExternalRecord;
};

// Previews the timing the server will store, so the dialogs can warn before saving.
export function useExternalTiming() {
  const { trains } = useOrganizationContext();
  return ({ trainId, direction, date, items, record }: Link): Status => {
    const train = (id: string) => trains.find((t) => t.id === id);
    const sprints = (id: string) =>
      train(id)?.pis.flatMap((pi) =>
        pi.iterations.map((i) => ({ ...i, piId: pi.id })),
      ) ?? [];
    const linked = items
      .filter((i) => !i.isRemoved)
      .map((item) => {
        const sprint = sprints(item.trainId).find(
          (s) => s.id === item.sprintId,
        );
        const team = train(item.trainId)?.teams.find(
          (t) => t.id === item.teamId,
        );
        return {
          trainId: item.trainId,
          isRemoved: false,
          sprint: sprint
            ? computeTeamIterationSchedule(
                sprint,
                item.teamId,
                team?.sprintOffsetWorkdays ?? 0,
              )
            : null,
        };
      });
    const kept = record && date === (record.expectedDate ?? '');
    // shortcut: archived Sprints are not in the context tree, so a date inside one can preview the Sprint before it; load them if that misleads.
    const landingId =
      kept && (date || record.landingSprintManual)
        ? record.landingSprintId
        : date
          ? deriveLandingSprintIdAcrossArt(date, sprints(trainId), [])
          : deriveUndatedLandingSprintId(
              direction,
              linked.filter((i) => i.trainId === trainId),
            );
    const landing = sprints(trainId).find((s) => s.id === landingId);
    const statuses = linked.map((item) =>
      evaluateExternalSprintTiming(
        {
          trainId,
          direction,
          status: record?.direction === direction ? record.status : 'upcoming',
          landingSprint: landing
            ? computeTeamIterationSchedule(landing, null, 0)
            : null,
        },
        item,
      ),
    );
    return worstFirst.find((s) => statuses.includes(s)) ?? 'not_evaluable';
  };
}
