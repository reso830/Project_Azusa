'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { getOrganizationContextTree } from '../../application/organization/cadence-service';
import { formatLocalDate } from '../../domain/calendar/iso-week';
import { computeTeamIterationSchedule } from '../../domain/organization/cadence';
import { reconcileActiveContext } from '../../domain/organization/context';
import { usePreferencesContext } from './PreferencesContext';

type Tree = Awaited<ReturnType<typeof getOrganizationContextTree>>['trains'];
type Selection = {
  trainId?: string;
  teamId?: string;
  piId?: string;
  iterationId?: string;
  explicit?: boolean;
};
const storageKey = 'azusa:active-context:v1';

function readSelection(): Selection {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return {
      trainId: typeof stored?.trainId === 'string' ? stored.trainId : undefined,
      teamId: typeof stored?.teamId === 'string' ? stored.teamId : undefined,
      piId: typeof stored?.piId === 'string' ? stored.piId : undefined,
      iterationId:
        typeof stored?.iterationId === 'string'
          ? stored.iterationId
          : undefined,
      explicit: stored?.explicit === true,
    };
  } catch {
    return {};
  }
}

function useOrganizationState() {
  const { state, settled: preferencesSettled } = usePreferencesContext();
  const preferences = state?.preferences;
  const [trains, setTrains] = useState<Tree>([]);
  const [stored, setStored] = useState<Selection>({});
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const response = await fetch('/api/organization/context', {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) {
        if (!controller.signal.aborted) setUnavailable(true);
        return;
      }
      const { trains } = (await response.json()) as { trains: Tree };
      if (!controller.signal.aborted && Array.isArray(trains)) {
        setTrains(trains);
        setLoaded(true);
        setUnavailable(false);
      }
    } catch {
      if (!controller.signal.aborted) setUnavailable(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Read browser storage after hydration so the first render matches the server.
    setStored(readSelection());
    void refresh();
    return () => request.current?.abort();
  }, [refresh]);

  const timeZone =
    preferences?.homeTimeZone ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = formatLocalDate(new Date(), timeZone).replaceAll('/', '-');
  const preferredTeamId =
    preferences?.defaultTeamStatus === 'active'
      ? preferences.defaultTeamId
      : undefined;
  const match = reconcileActiveContext(trains, stored, today, preferredTeamId);
  const team =
    match.train?.teams.find((team) => team.id === match.team?.id) ?? null;
  const pi = match.train?.pis.find((pi) => pi.id === match.pi?.id) ?? null;
  const sprintSchedules =
    team && pi
      ? pi.iterations.map((iteration) =>
          computeTeamIterationSchedule(
            { ...iteration, piId: pi.id },
            team.id,
            team.sprintOffsetWorkdays,
          ),
        )
      : [];
  const savedIteration = pi?.iterations.find(
    (iteration) => iteration.id === stored.iterationId,
  );
  const currentSprint = sprintSchedules.find(
    (sprint) =>
      sprint.scheduledStartDate <= today && today <= sprint.scheduledEndDate,
  );
  const selected = {
    train: match.train,
    team,
    pi,
    iteration:
      savedIteration ??
      pi?.iterations.find(
        (iteration) => iteration.id === currentSprint?.iterationId,
      ) ??
      pi?.iterations[0] ??
      null,
  };
  const trainId = selected.train?.id;
  const teamId = selected.team?.id;
  const piId = selected.pi?.id;
  const savedPiId = stored.piId === piId ? piId : undefined;
  const savedIterationId = savedIteration?.id;
  const explicit = stored.teamId === teamId && stored.explicit === true;
  useEffect(() => {
    if (!loaded || !preferencesSettled) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          trainId,
          teamId,
          piId: savedPiId,
          iterationId: savedIterationId,
          explicit,
        }),
      );
    } catch {}
  }, [
    loaded,
    preferencesSettled,
    trainId,
    teamId,
    savedPiId,
    savedIterationId,
    explicit,
  ]);

  function setTeamId(id: string) {
    const train = trains.find((train) =>
      train.teams.some((team) => team.id === id),
    );
    if (!train) return;
    setStored({
      trainId: train.id,
      teamId: id,
      piId: train.id === trainId ? savedPiId : undefined,
      iterationId: train.id === trainId ? savedIterationId : undefined,
      explicit: true,
    });
  }

  function setPiId(id: string) {
    if (!selected.train?.pis.some((pi) => pi.id === id)) return;
    setStored({
      trainId,
      teamId,
      piId: id,
      iterationId: id === piId ? savedIterationId : undefined,
      explicit,
    });
  }

  const setSelection = useCallback(
    ({
      teamId,
      piId,
      iterationId,
    }: {
      teamId: string;
      piId: string;
      iterationId?: string;
    }) => {
      const train = trains.find((entry) =>
        entry.teams.some((team) => team.id === teamId),
      );
      const pi = train?.pis.find((pi) => pi.id === piId);
      if (!train || !pi) return false;
      const hasIteration = (id: string | undefined) =>
        pi.iterations.some((iteration) => iteration.id === id);
      if (iterationId !== undefined && !hasIteration(iterationId)) return false;
      setStored((current) => ({
        trainId: train.id,
        teamId,
        piId,
        explicit: true,
        iterationId:
          iterationId ??
          (hasIteration(current.iterationId) ? current.iterationId : undefined),
      }));
      return true;
    },
    [trains],
  );

  return {
    trains,
    selected,
    timeZone,
    sprintSchedules,
    setTeamId,
    setPiId,
    setSelection,
    refresh,
    loading: loading || !preferencesSettled,
    unavailable,
  };
}

const OrganizationContext = createContext<ReturnType<
  typeof useOrganizationState
> | null>(null);

export function OrganizationContextProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <OrganizationContext.Provider value={useOrganizationState()}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganizationContext() {
  const context = useContext(OrganizationContext);
  if (!context) throw new Error('OrganizationContextProvider is required.');
  return context;
}
