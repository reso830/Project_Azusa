'use client';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { z } from 'zod';
import type { PreferencesStateResponse } from '../../application/preferences/preferences-service';
import type {
  UpdatePreferencesSchema,
  UpdateProfileSchema,
} from '../../domain/preferences/schemas';

type ProfilePatch = Omit<z.input<typeof UpdateProfileSchema>, 'memberId'>;
type PreferencesPatch = Omit<
  z.input<typeof UpdatePreferencesSchema>,
  'memberId'
>;
type PreferencesError = { code: string; message: string; details: unknown[] };
type RequestResult =
  | { ok: true; state: PreferencesStateResponse }
  | { ok: false; error: PreferencesError };
type Write = {
  method: 'PATCH' | 'PUT' | 'DELETE';
  endpoint: '' | '/profile' | '/operator';
  body: { memberId: string } & Record<string, unknown>;
  bindingVersion?: number;
};
type PendingWrite = Write & { complete: ((result: RequestResult) => void)[] };

function failure(code: string, message: string): RequestResult {
  return { ok: false, error: { code, message, details: [] } };
}

async function requestState(
  endpoint: Write['endpoint'],
  options?: RequestInit,
): Promise<RequestResult> {
  try {
    const response = await fetch(`/api/preferences${endpoint}`, {
      cache: 'no-store',
      ...options,
    });
    if (response.ok)
      return {
        ok: true,
        state: (await response.json()) as PreferencesStateResponse,
      };
    const { error } = (await response.json()) as {
      error?: Partial<PreferencesError>;
    };
    if (typeof error?.code === 'string' && typeof error.message === 'string') {
      return {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details ?? [],
        },
      };
    }
  } catch {
    return failure(
      'PREFERENCES_UNAVAILABLE',
      'Preferences could not be reached. Try again.',
    );
  }
  return failure(
    'PREFERENCES_UNAVAILABLE',
    'Preferences could not be loaded or saved. Try again.',
  );
}

function usePreferencesState() {
  const pathname = usePathname();
  const [state, setState] = useState<PreferencesStateResponse | null>(null);
  const [settled, setSettled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const latestState = useRef<PreferencesStateResponse | null>(null);
  const sequence = useRef(0);
  const applied = useRef(0);
  const bindingVersion = useRef(0);
  const read = useRef<AbortController | null>(null);
  const queue = useRef<PendingWrite[]>([]);
  const writing = useRef(false);
  const refreshAfterWrites = useRef(false);

  const apply = useCallback((id: number, next: PreferencesStateResponse) => {
    if (id <= applied.current) return;
    applied.current = id;
    if (latestState.current?.activeMember?.id !== next.activeMember?.id) {
      bindingVersion.current += 1;
    }
    latestState.current = next;
    setState(next);
    setUnavailable(false);
    setSettled(true);
  }, []);

  const refresh = useCallback(async () => {
    if (writing.current || queue.current.length) {
      refreshAfterWrites.current = true;
      return;
    }
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    const id = ++sequence.current;
    setLoading(true);
    const result = await requestState('', { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (id === sequence.current) {
      if (result.ok) apply(id, result.state);
      else {
        setUnavailable(true);
        setSettled(true);
      }
    }
    setLoading(false);
  }, [apply]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Fetch state when the shell enters a route.
    void refresh();
  }, [pathname, refresh]);
  useEffect(() => () => read.current?.abort(), []);

  const flush = useCallback(async () => {
    if (writing.current) return;
    writing.current = true;
    for (
      let write = queue.current.shift();
      write;
      write = queue.current.shift()
    ) {
      let result: RequestResult;
      if (
        write.method === 'PATCH' &&
        (write.bindingVersion !== bindingVersion.current ||
          write.body.memberId !== latestState.current?.activeMember?.id)
      ) {
        result = failure(
          'CONFLICT',
          'The linked Member has changed. Open Preferences again before saving.',
        );
      } else {
        const id = ++sequence.current;
        result = await requestState(write.endpoint, {
          method: write.method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(write.body),
        });
        if (result.ok) apply(id, result.state);
      }
      if (!result.ok && result.error.code === 'CONFLICT')
        refreshAfterWrites.current = true;
      for (const complete of write.complete) complete(result);
    }
    writing.current = false;
    if (refreshAfterWrites.current) {
      refreshAfterWrites.current = false;
      void refresh();
    }
  }, [apply, refresh]);

  const enqueue = useCallback(
    (write: Write) =>
      new Promise<RequestResult>((complete) => {
        const tail = queue.current.at(-1);
        if (
          write.method === 'PATCH' &&
          tail?.method === 'PATCH' &&
          tail.endpoint === write.endpoint &&
          tail.bindingVersion === write.bindingVersion &&
          tail.body.memberId === write.body.memberId
        ) {
          tail.body = { ...tail.body, ...write.body };
          tail.complete.push(complete);
        } else {
          queue.current.push({ ...write, complete: [complete] });
        }
        void flush();
      }),
    [flush],
  );

  const selectOperator = useCallback(
    (memberId: string) => {
      let detectedTimeZone: string | undefined;
      try {
        detectedTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      } catch {
        // The API supplies the UTC default when detection fails.
      }
      return enqueue({
        method: 'PUT',
        endpoint: '/operator',
        body: { memberId, detectedTimeZone },
      });
    },
    [enqueue],
  );

  const unlinkOperator = useCallback(
    (memberId: string) =>
      enqueue({ method: 'DELETE', endpoint: '/operator', body: { memberId } }),
    [enqueue],
  );

  const save = useCallback(
    (endpoint: '' | '/profile', patch: ProfilePatch | PreferencesPatch) => {
      const memberId = latestState.current?.activeMember?.id;
      if (!memberId)
        return Promise.resolve(
          failure('CONFLICT', 'Link a Member before saving Preferences.'),
        );
      return enqueue({
        method: 'PATCH',
        endpoint,
        body: { ...patch, memberId },
        bindingVersion: bindingVersion.current,
      });
    },
    [enqueue],
  );

  return {
    state,
    settled,
    loading,
    unavailable,
    refresh,
    selectOperator,
    unlinkOperator,
    saveProfile: useCallback(
      (patch: ProfilePatch) => save('/profile', patch),
      [save],
    ),
    savePreferences: useCallback(
      (patch: PreferencesPatch) => save('', patch),
      [save],
    ),
  };
}

const PreferencesContext = createContext<ReturnType<
  typeof usePreferencesState
> | null>(null);

export function PreferencesContextProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <PreferencesContext.Provider value={usePreferencesState()}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferencesContext() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('PreferencesContextProvider is required.');
  return context;
}
