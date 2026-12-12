'use client';
import { useEffect } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './registry.module.css';

export function RegistryToast({
  toast,
  dismiss,
}: {
  toast: { message: string; key?: string };
  dismiss: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(dismiss, 4000);
    return () => window.clearTimeout(timer);
  }, [dismiss, toast]);
  return (
    <div className={styles.toast} role="status">
      <KumikoIcon name="check" size={16} />
      <span>
        {toast.key && <strong className={styles.mono}>{toast.key} </strong>}
        {toast.message}
      </span>
    </div>
  );
}
