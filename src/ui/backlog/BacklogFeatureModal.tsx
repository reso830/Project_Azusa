import { useCallback, useEffect, useState } from 'react';
import type {
  FeatureDetail,
  RegistryView,
} from '@/domain/registry/read-models';
import { api, MutationDialog } from '../organization/controls';
import { FeatureDetailModal } from '../registry/FeatureDetailModal';
import { DeleteConfirmModal } from '../registry/DeleteConfirmModal';
import { RegistryToast } from '../registry/RegistryToast';

export function BacklogFeatureModal({
  id,
  trainId,
  close,
  refresh,
}: {
  id: string;
  trainId: string;
  close: () => void;
  refresh: () => void;
}) {
  const [view, setView] = useState<RegistryView>();
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<FeatureDetail>();
  const [toast, setToast] = useState<{ message: string; key?: string }>();
  const dismiss = useCallback(() => setToast(undefined), []);
  useEffect(() => {
    const controller = new AbortController();
    void api<RegistryView>(
      '/api/registry?trainId=' + encodeURIComponent(trainId),
      controller.signal,
    ).then(
      (result) => {
        if (!controller.signal.aborted) setView(result);
      },
      (cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      },
    );
    return () => controller.abort();
  }, [trainId]);
  const art = view?.trains.find((t) => t.id === trainId);
  if (!view || !art)
    return (
      <MutationDialog title="Feature details" busy={false} close={close}>
        <p role={error ? 'alert' : 'status'}>
          {error ?? (view ? 'ART unavailable.' : 'Loading feature…')}
        </p>
        <button type="button" onClick={close}>
          Close
        </button>
      </MutationDialog>
    );
  if (deleting)
    return (
      <DeleteConfirmModal
        target={{ feature: deleting }}
        view={view}
        close={close}
        onSaved={refresh}
        refresh={refresh}
        showFeatures={close}
      />
    );
  return (
    <FeatureDetailModal
      id={id}
      artName={art.name}
      view={view}
      close={close}
      onSaved={(message, key) => {
        setToast({ message, key });
        refresh();
      }}
      onDelete={setDeleting}
      feedback={toast && <RegistryToast toast={toast} dismiss={dismiss} />}
    />
  );
}
