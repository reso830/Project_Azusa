import { useEffect, useState } from 'react';
import { api, ApiRequestError, MutationDialog } from '../organization/controls';
import type { FeatureDetail } from '@/domain/registry/read-models';
import type { previewFeatureChangeImpact } from '@/application/registry/registry-service';
import { AffectedBriefItems } from '../pi-brief/BriefImpact';
import s from './feature-page.module.css';
type Preview = Awaited<ReturnType<typeof previewFeatureChangeImpact>>;
export type Change =
  { projectId: string } | { piId: string } | { owningTeamId: string };

/** Reads what a Feature change affects. An empty query reads nothing. */
export function useFeatureImpact(id: string, query: string) {
  const [preview, set] = useState<Preview>();
  const [error, fail] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!query) return;
    const a = new AbortController();
    api<Preview>(`/api/registry/features/${id}/impact?${query}`, a.signal).then(
      (p) => {
        if (!a.signal.aborted) set(p);
      },
      (e) => {
        if (!a.signal.aborted) fail(e.message);
      },
    );
    return () => a.abort();
  }, [attempt, id, query]);
  return {
    preview,
    error,
    refresh: () => {
      set(undefined);
      fail('');
      retry((n) => n + 1);
    },
  };
}

export function FeatureImpactConfirmModal({
  id,
  name,
  change,
  close,
  saved,
  deleted,
}: {
  id: string;
  name?: string;
  change: Change | 'delete';
  close: () => void;
  saved: (f: FeatureDetail) => void;
  deleted?: () => void;
}) {
  const [busy, pending] = useState(false);
  const [error, fail] = useState('');
  const deleting = change === 'delete';
  const query = new URLSearchParams(
    deleting
      ? { action: 'delete' }
      : 'projectId' in change
        ? { targetProjectId: change.projectId }
        : 'piId' in change
          ? { targetPiId: change.piId }
          : { targetTeamId: change.owningTeamId },
  ).toString();
  const { preview, error: readError, refresh } = useFeatureImpact(id, query);
  const project = preview?.projectChange,
    pi = preview?.piChange;
  const count =
    project?.affectedWorkItemCount ?? pi?.mismatchedWorkItemCount ?? 0;
  const unaffected =
    preview &&
    !deleting &&
    !count &&
    !preview.affectedObjectives.length &&
    !preview.affectedRisks.length;
  async function confirm() {
    if (!preview || busy) return;
    pending(true);
    const body = { expectedImpactPreviewRevision: preview.previewRevision };
    const path = '/api/registry/features/' + id;
    try {
      if (deleting) {
        await api(path, undefined, 'DELETE', body);
        deleted?.();
      } else {
        const result = await api<{ feature: FeatureDetail }>(
          path,
          undefined,
          'PATCH',
          { ...change, ...body },
        );
        saved(result.feature);
      }
    } catch (e) {
      fail((e as Error).message);
      if (e instanceof ApiRequestError && e.status === 409) refresh();
    } finally {
      pending(false);
    }
  }
  useEffect(() => {
    if (unaffected && !error && !busy) {
      const timer = setTimeout(() => void confirm(), 0);
      return () => clearTimeout(timer);
    }
  });
  const message = error || readError;
  return (
    <MutationDialog
      title={
        deleting
          ? 'Delete feature?'
          : 'projectId' in change
            ? 'Change project?'
            : 'piId' in change
              ? 'Move to another PI?'
              : 'Change Team?'
      }
      close={close}
      busy={busy}
      className={s.confirm}
    >
      {message && <p role="alert">{message}</p>}
      {!preview && !message && <p>Checking impact…</p>}
      {deleting && <p>{name}</p>}
      {project && (
        <p>
          Move {count} work items to {project.toProjectName} (
          {project.activeAffectedWorkItemCount} active,{' '}
          {project.removedAffectedWorkItemCount} Removed). This resets{' '}
          {project.boardPlacementResetCount} board placements.
        </p>
      )}
      {pi && count > 0 && (
        <p>
          {count} work items will be outside {pi.toPiName}. Their PIs, Sprints
          and board placements will stay unchanged.
        </p>
      )}
      <ul>
        {(project ?? pi)?.sampleItems.map((item) => (
          <li key={item.id}>
            {item.workItemKey} · {item.title}
          </li>
        ))}
      </ul>
      {preview && (
        <AffectedBriefItems
          objectives={preview.affectedObjectives}
          risks={preview.affectedRisks}
        />
      )}
      <button disabled={busy} onClick={close}>
        Cancel
      </button>{' '}
      <button
        className={s.primary}
        disabled={!preview || busy}
        onClick={confirm}
      >
        {deleting ? 'Delete feature' : 'Confirm'}
      </button>
    </MutationDialog>
  );
}
