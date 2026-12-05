'use client';

import { useEffect, useState } from 'react';
import type { getBackupAndDataView } from '@/application/settings/backup-data-service';
import { SettingsHeading } from './SettingsShell';
import styles from './settings.module.css';

type View = Awaited<ReturnType<typeof getBackupAndDataView>>;
const dateLabel = (value: string) => new Date(value).toLocaleString();

export function BackupAndDataSection() {
  const [view, setView] = useState<View>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/settings/backup-data', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Backup and data is unavailable');
        const payload = (await response.json()) as View;
        if (!controller.signal.aborted) setView(payload);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <>
      <SettingsHeading title="Backup and data">
        Azusa keeps everything in a local database on this computer. Nothing
        leaves the machine.
      </SettingsHeading>
      {error ? (
        <div role="alert" className={styles.problem}>
          Backup and data is unavailable.{' '}
          <button
            className={styles.secondary}
            onClick={() => {
              setError(false);
              setAttempt(attempt + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !view ? (
        <p role="status">Loading backup and database information…</p>
      ) : (
        <BackupCards view={view} />
      )}
    </>
  );
}

function BackupCards({ view }: { view: View }) {
  const { database, backupDirectory, backups, retention, cliCommands } = view;
  const healthy = database.status === 'healthy';
  const startupMessage =
    view.startupBackupTrigger &&
    {
      auto: 'Azusa created an automatic snapshot on this startup.',
      skipped_daily_exists:
        'Azusa skipped this startup snapshot because an automatic snapshot already exists for today.',
      skipped_cold_start:
        'Azusa started with a new database. There was no existing database to snapshot.',
      skipped_unverified:
        'Azusa skipped this startup snapshot because the existing database was unverified.',
    }[view.startupBackupTrigger];
  return (
    <>
      <section className={styles.card} aria-label="Database">
        <h3>Database</h3>
        <div className={styles.databaseBody}>
          <div
            className={`${styles.databaseState} ${healthy ? styles.healthy : styles.problem}`}
          >
            <span className={styles.databaseGlyph} aria-hidden="true">
              {healthy ? '✓' : '!'}
            </span>
            <strong>{healthy ? 'Healthy' : 'Problem found'}</strong>
          </div>
          <dl className={styles.metadata}>
            <dt>Location</dt>
            <dd>
              <code>{database.location}</code>
            </dd>
            <dt>Schema version</dt>
            <dd>{database.schemaVersion ?? 'Unavailable'}</dd>
            <dt>Last checked</dt>
            <dd>
              <time dateTime={database.lastCheckedAt}>
                {dateLabel(database.lastCheckedAt)}
              </time>
            </dd>
            {!healthy && (
              <>
                <dt>Issue</dt>
                <dd className={styles.issue}>{database.issue}</dd>
              </>
            )}
          </dl>
        </div>
        {!healthy && (
          <p role="alert" className={styles.problem}>
            {database.nextSteps}
          </p>
        )}
      </section>
      <section className={styles.card} aria-label="Backups">
        <div className={styles.toolbar}>
          <h3>Backups</h3>
          <span>
            {retention.automaticCount} automatic · {retention.manualCount}{' '}
            manual
          </span>
        </div>
        <p className={styles.status}>
          Stored in <code>{backupDirectory}</code>. Every snapshot is verified.
          Azusa takes one automatically on the first start of each day and
          before any database update. It keeps the last {retention.maxAutomatic}{' '}
          automatic ones. Manual snapshots stay until you delete them.
        </p>
        {startupMessage && <p className={styles.status}>{startupMessage}</p>}
        {backups.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Snapshot</th>
                  <th>Kind</th>
                  <th>Taken</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((backup) => (
                  <tr key={backup.backupId}>
                    <td>
                      <code>{backup.backupId}</code>
                    </td>
                    <td>
                      {backup.kind === 'automatic' ? 'Automatic' : 'Manual'}
                    </td>
                    <td>
                      <time dateTime={backup.createdAt}>
                        {dateLabel(backup.createdAt)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No verified backups yet.</p>
        )}
      </section>
      <section className={styles.card} aria-label="Back up or restore">
        <h3>Back up or restore</h3>
        <p>
          Run these commands from the Azusa project directory. Stop Azusa before
          creating a manual backup or replacing the active database.
        </p>
        <dl className={styles.commands}>
          <div>
            <dt>Back up</dt>
            <dd>
              <code>{cliCommands.backup}</code>
            </dd>
          </div>
          <div>
            <dt>Verify a backup with a sibling restore</dt>
            <dd>
              <code>{cliCommands.verifyRestore}</code>
            </dd>
          </div>
          <div>
            <dt>Replace the active database</dt>
            <dd>
              <code>{cliCommands.activeRestore}</code>
            </dd>
          </div>
        </dl>
        <p className={styles.warning}>
          Pick a known-good snapshot. The newest startup snapshot may already
          contain the problem. Azusa keeps the replaced database as{' '}
          <code>db-replaced-…</code> next to it. See the recovery runbook in{' '}
          <code>docs/operations/database-and-recovery.md</code> first.
        </p>
      </section>
    </>
  );
}
