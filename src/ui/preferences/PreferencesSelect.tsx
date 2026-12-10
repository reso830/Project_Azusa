import type { ComponentPropsWithRef } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './preferences.module.css';

export function PreferencesSelect({
  className,
  ...props
}: ComponentPropsWithRef<'select'>) {
  return (
    <span
      className={className ? `${styles.select} ${className}` : styles.select}
    >
      <select {...props} />
      <KumikoIcon name="chevron" size={13} />
    </span>
  );
}
