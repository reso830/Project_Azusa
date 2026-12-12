'use client';
import { useId, useRef, type ReactNode } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import {
  closeActionDisclosure,
  useDismissActionDisclosure,
} from '../organization/controls';
import styles from './registry.module.css';

export function RegistryMenu({
  label,
  trigger,
  className,
  children,
}: {
  label: string;
  trigger?: ReactNode;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const id = useId();
  useDismissActionDisclosure(menu);
  return (
    <details className={`${styles.menu} ${className ?? ''}`} id={id} ref={menu}>
      <summary aria-label={label}>
        {trigger ?? <KumikoIcon name="more" size={16} />}
      </summary>
      <div className={styles.menuContent}>
        {children(() => {
          const disclosure = document.getElementById(id);
          if (disclosure instanceof HTMLDetailsElement)
            closeActionDisclosure(disclosure);
        })}
      </div>
    </details>
  );
}
