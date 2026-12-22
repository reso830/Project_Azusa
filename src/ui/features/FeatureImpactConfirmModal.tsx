import { useEffect, useState } from 'react';
import { api, ApiRequestError, MutationDialog } from '../organization/controls';
import type { FeatureDetail } from '@/domain/registry/read-models';
import type { previewFeatureChangeImpact } from '@/application/registry/registry-service';
import s from './feature-page.module.css';
type Preview = Awaited<ReturnType<typeof previewFeatureChangeImpact>>;
export type Change = { projectId: string } | { piId: string };
export function FeatureImpactConfirmModal({
  id,
  change,
  close,
  saved,
}: {
  id: string;
  change: Change;
  close: () => void;
  saved: (f: FeatureDetail) => void;
}) {
  const [preview, set] = useState<Preview>();
  const [busy, pending] = useState(false);
  const [error, fail] = useState('');
  const [attempt, retry] = useState(0);
  const path = '/api/registry/features/' + id;
  const query = new URLSearchParams(change).toString();
  useEffect(() => {
    const a = new AbortController();
    api<Preview>(path + '/impact?' + query, a.signal).then(
      (p) => {
        if (!a.signal.aborted) set(p);
      },
      (e) => {
        if (!a.signal.aborted) fail(e.message);
      },
    );
    return () => a.abort();
  }, [attempt, path, query]);
  const project = preview?.projectChange,
    pi = preview?.piChange;
  const count = project?.affectedWorkItemCount ?? pi?.mismatchedWorkItemCount;
  async function confirm() {
    if (!preview || busy) return;
    pending(true);
    try {
      const result = await api<{ feature: FeatureDetail }>(
        path,
        undefined,
        'PATCH',
        { ...change, expectedImpactPreviewRevision: preview.previewRevision },
      );
      saved(result.feature);
    } catch (e) {
      fail((e as Error).message);
      if (e instanceof ApiRequestError && e.status === 409) {
        set(undefined);
        retry((n) => n + 1);
      }
    } finally {
      pending(false);
    }
  }
  useEffect(() => {
    if (count === 0 && !error && !busy) {
      const timer = setTimeout(() => void confirm(), 0);
      return () => clearTimeout(timer);
    }
  });
  return (
    <MutationDialog
      title={'projectId' in change ? 'Change project?' : 'Move to another PI?'}
      close={close}
      busy={busy}
      className={s.confirm}
    >
      {error && <p role="alert">{error}</p>}
      {!preview && !error && <p>Checking impact…</p>}
      {project && (
        <p>
          Move {count} work items to {project.toProjectName} (
          {project.activeAffectedWorkItemCount} active,{' '}
          {project.removedAffectedWorkItemCount} Removed). This resets{' '}
          {project.boardPlacementResetCount} board placements.
        </p>
      )}
      {pi && (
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
      <button disabled={busy} onClick={close}>
        Cancel
      </button>{' '}
      <button
        className={s.primary}
        disabled={!preview || busy}
        onClick={confirm}
      >
        Confirm
      </button>
    </MutationDialog>
  );
}
