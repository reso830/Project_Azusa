import type { ReactNode } from 'react';
import styles from './registry.module.css';

export function WorkItemHeading({
  stripe,
  identity,
  title,
  actions,
}: {
  stripe: string;
  identity: ReactNode;
  title: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className={styles.workHeading}>
      <span
        className={styles.workStripe}
        style={{ background: stripe }}
        aria-hidden="true"
      />
      <div className={styles.workTitle}>
        {identity}
        {title}
      </div>
      <div className={styles.workActions}>{actions}</div>
    </div>
  );
}

export function WorkItemMeta({ children }: { children: ReactNode }) {
  return <div className={styles.workMeta}>{children}</div>;
}

export function WorkItemDetails({ children }: { children: ReactNode }) {
  return (
    <section className={styles.workDetails} aria-labelledby="work-item-details">
      <h4 id="work-item-details">Details</h4>
      <dl>{children}</dl>
    </section>
  );
}
