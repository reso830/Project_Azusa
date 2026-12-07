'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SETTINGS_NAV_GROUPS } from '@/domain/settings/nav';
import styles from './settings.module.css';

export function SettingsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className={styles.shell}>
      <nav className={styles.nav} aria-label="Settings sections">
        <h1>Settings</h1>
        {SETTINGS_NAV_GROUPS.map(({ label, items }) => (
          <section key={label} className={styles.navGroup} aria-label={label}>
            <h2>{label}</h2>
            {items.map((item) =>
              item.disabled ? (
                <span
                  key={item.label}
                  className={styles.navItem}
                  aria-disabled="true"
                >
                  {item.label}
                  <small>{item.availabilityNote}</small>
                </span>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={styles.navItem}
                  aria-current={pathname === item.href ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              ),
            )}
          </section>
        ))}
      </nav>
      <div className={styles.section}>{children}</div>
    </div>
  );
}

export function SettingsHeading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className={styles.heading}>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </header>
  );
}
