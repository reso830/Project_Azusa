'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import {
  WorkItemDetailView,
  type Action,
  type WorkItemPatch,
} from './WorkItemDetailView';
import { CloseWorkItemDialog, type CloseResult } from './CloseWorkItemDialog';
import { RemoveWorkItemDialog } from './RemoveWorkItemDialog';
import { DeleteWorkItemDialog } from './DeleteWorkItemDialog';
import { ChangeTypeDialog } from './ChangeTypeDialog';
import { MoveTeamDialog } from './MoveTeamDialog';
import { DuplicateWorkItemDialog } from './DuplicateWorkItemDialog';
import { workItemPath } from './WorkItemActionForm';
import styles from './work-items.module.css';

export function WorkItemPageClient({
  workItemId,
  copyOf,
}: {
  workItemId: string;
  copyOf?: string;
}) {
  return (
    <WorkItemRecord
      key={workItemId}
      workItemId={workItemId}
      mode="page"
      copyOf={copyOf}
    />
  );
}

export function WorkItemRecord({
  workItemId,
  mode,
  close,
  copyOf,
  onMutated,
}: {
  workItemId: string;
  mode: 'page' | 'modal';
  close?: () => void;
  copyOf?: string;
  onMutated?: () => void;
}) {
  const router = useRouter();
  const { timeZone } = useOrganizationContext();
  const [detail, setDetail] = useState<WorkItemDetail>();
  const [error, setError] = useState('');
  const [readError, setReadError] = useState<'missing' | 'retry'>();
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [action, setAction] = useState<Action>();
  const [advisory, setAdvisory] =
    useState<Extract<CloseResult, { requiresConfirmation: true }>>();
  const [undoSource, setUndoSource] = useState<string | undefined>(copyOf);
  const writing = useRef(false);
  const clockQuery = '?tz=' + encodeURIComponent(timeZone);
  const initialPath = workItemPath(workItemId) + clockQuery;
  const path = workItemPath(detail?.id ?? workItemId);
  useEffect(() => {
    const controller = new AbortController();
    fetch(initialPath, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 404 || response.status === 400) {
          if (!controller.signal.aborted) setReadError('missing');
          return;
        }
        if (!response.ok) throw new Error('Unable to load work item');
        const result = (await response.json()) as WorkItemDetail;
        if (!controller.signal.aborted) {
          setDetail(result);
          setStale(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setReadError('retry');
      });
    return () => controller.abort();
  }, [initialPath, attempt]);
  const title = detail?.workItemKey;
  useEffect(() => {
    if (mode !== 'page') return;
    const previous = document.title;
    document.title = title
      ? `${title} · Azusa`
      : readError === 'missing'
        ? 'Work item not found · Azusa'
        : 'Work item · Azusa';
    return () => {
      document.title = previous;
    };
  }, [mode, readError, title]);

  async function run(operation: () => Promise<void>) {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'The change could not be saved.',
      );
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  async function patch(body: WorkItemPatch) {
    return run(async () => {
      setDetail(
        await api<WorkItemDetail>(path + clockQuery, undefined, 'PATCH', body),
      );
      onMutated?.();
    });
  }
  async function transition(
    next: 'close' | 'reopen' | 'restore',
    stateId?: string,
  ) {
    return run(async () => {
      if (next === 'close') {
        const result = await api<CloseResult>(
          path + '/close' + clockQuery,
          undefined,
          'POST',
          {},
        );
        if (result.requiresConfirmation) {
          setAdvisory(result);
          return;
        }
        setDetail(result.workItem);
        onMutated?.();
        return;
      }
      setDetail(
        await api<WorkItemDetail>(
          path + '/' + next + clockQuery,
          undefined,
          'POST',
          stateId ? { stateId } : {},
        ),
      );
      onMutated?.();
    });
  }

  if (!detail || stale) {
    let content: ReactNode;
    if (readError === 'missing')
      content = (
        <>
          <h1>Work item not found</h1>
          <Link href="/work-items">Work items</Link>
        </>
      );
    else if (readError || stale)
      content = (
        <>
          <p role="alert">
            {stale
              ? 'Change saved. Reload the work item to see the latest details.'
              : 'Unable to load this work item.'}
          </p>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              setReadError(undefined);
              retry(attempt + 1);
            }}
          >
            Retry
          </button>
        </>
      );
    else content = <p role="status">Loading work item…</p>;
    return (
      <div className={styles.loadState}>
        {content}
        {close && (
          <button type="button" className={styles.quiet} onClick={close}>
            Close
          </button>
        )}
      </div>
    );
  }

  function dismissAction() {
    setAction(undefined);
    setAdvisory(undefined);
  }
  function saved(next: WorkItemDetail) {
    setDetail(next);
    setError('');
    dismissAction();
    onMutated?.();
  }
  function duplicate(copy: WorkItemDetail) {
    if (!detail) return;
    if (mode === 'page') {
      dismissAction();
      onMutated?.();
      router.push(`/work-items/${copy.id}?copyOf=${detail.id}`);
    } else {
      setUndoSource(detail.id);
      saved(copy);
    }
  }
  const dialog = { detail, clockQuery, close: dismissAction, saved };

  return (
    <>
      <WorkItemDetailView
        key={detail.id}
        detail={detail}
        mode={mode}
        close={close}
        error={error}
        busy={busy}
        patch={patch}
        transition={transition}
        refresh={() => {
          onMutated?.();
          // No write lock here: the dialog already saved, and locking would drop focus.
          api<WorkItemDetail>(path + clockQuery).then(setDetail, () =>
            setStale(true),
          );
        }}
        onAction={(next) => {
          setError('');
          setAction(next);
        }}
        write={(method, suffix, data) =>
          run(async () => {
            await api(path + suffix, undefined, method, data);
            onMutated?.();
            try {
              setDetail(await api<WorkItemDetail>(path + clockQuery));
            } catch {
              setStale(true);
            }
          })
        }
      />
      {advisory && <CloseWorkItemDialog {...dialog} {...advisory} />}
      {action === 'remove' && <RemoveWorkItemDialog {...dialog} />}
      {action === 'change-type' && <ChangeTypeDialog {...dialog} />}
      {action === 'move' && <MoveTeamDialog {...dialog} />}
      {action === 'duplicate' && (
        <DuplicateWorkItemDialog {...dialog} saved={duplicate} />
      )}
      {action === 'delete' && (
        <DeleteWorkItemDialog
          detail={detail}
          clockQuery={clockQuery}
          close={dismissAction}
          deleted={() => {
            onMutated?.();
            if (mode === 'modal') close?.();
            else router.replace('/work-items');
          }}
        />
      )}
      {undoSource && detail.createdByDuplicate && (
        <div className={styles.workItemToast}>
          <span role="status">Copy created.</span>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const source = undoSource;
                await api(path + '/undo-duplicate', undefined, 'POST', {});
                onMutated?.();
                setUndoSource(undefined);
                if (mode === 'page')
                  router.replace(`/work-items/${encodeURIComponent(source)}`);
                else {
                  try {
                    setDetail(
                      await api<WorkItemDetail>(
                        workItemPath(source) + clockQuery,
                      ),
                    );
                  } catch {
                    close?.();
                  }
                }
              })
            }
          >
            Undo
          </button>
          <button
            type="button"
            aria-label="Dismiss copy notification"
            onClick={() => setUndoSource(undefined)}
          >
            <KumikoIcon name="close" size={15} />
          </button>
        </div>
      )}
    </>
  );
}
