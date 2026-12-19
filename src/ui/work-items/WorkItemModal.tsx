'use client';

import { useLayoutEffect, useRef } from 'react';
import { WorkItemRecord } from './WorkItemPageClient';
import styles from './work-items.module.css';

export function WorkItemModal({
  workItemId,
  onClose,
  onMutated,
}: {
  workItemId: string;
  onClose?: () => void;
  onMutated?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  function close() {
    dialog.current?.close();
    onClose?.();
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Work item details"
      className={styles.modal}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <WorkItemRecord
        key={workItemId}
        workItemId={workItemId}
        mode="modal"
        close={close}
        onMutated={onMutated}
      />
    </dialog>
  );
}
