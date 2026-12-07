'use client';

import { useEffect, useState } from 'react';
import type { getBackupAndDataView } from '@/application/settings/backup-data-service';
import { KumikoIcon } from '../icons/KumikoIcon';
import { SettingsHeading } from './SettingsShell';
import styles from './settings.module.css';
import detail from './settings-detail.module.css';

type View = Awaited<ReturnType<typeof getBackupAndDataView>>;
function dateLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const day = date.toDateString();
  const relative =
    day === today.toDateString()
      ? 'Today'
      : day === yesterday.toDateString()
        ? 'Yesterday'
        : date.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year:
              date.getFullYear() === today.getFullYear()
                ? undefined
                : 'numeric',
          });
  return `${relative}, ${date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })}`;
}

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
      <section
        className={`${styles.card} ${detail.responsiveCard}`}
        aria-label="Database"
      >
        <h3>Database</h3>
        <div className={detail.databaseBody}>
          <div
            className={detail.databaseState}
            data-healthy={healthy}
            role="status"
          >
            <span className={detail.databaseIcon}>
              {healthy ? (
                <KumikoIcon name="check" size={20} />
              ) : (
                <svg
                  aria-hidden="true"
                  width={20}
                  height={20}
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M10.5 5.5H13.5L13.05 13.5H10.95Z M10.5 15.5H13.5V18.3H10.5Z" />
                </svg>
              )}
            </span>
            <strong>{healthy ? 'Healthy' : 'Problem found'}</strong>
          </div>
          <dl className={detail.metadata}>
            <dt>Location</dt>
            <dd>
              <code>{database.location}</code>
            </dd>
            <dt>Schema</dt>
            <dd>
              {database.schemaVersion
                ? `Migration ${database.schemaVersion}`
                : 'Unavailable'}
            </dd>
            <dt>Last checked</dt>
            <dd>
              <time dateTime={database.lastCheckedAt}>
                {dateLabel(database.lastCheckedAt)}
              </time>
            </dd>
            {!healthy && (
              <>
                <dt>Issue</dt>
                <dd className={detail.issue}>{database.issue}</dd>
              </>
            )}
          </dl>
        </div>
        {!healthy && database.nextSteps && (
          <p role="alert" className={detail.recoveryNotice}>
            <KumikoIcon name="info" size={16} color="#B42318" />
            <span>{database.nextSteps}</span>
          </p>
        )}
      </section>
      <section className={styles.card} aria-label="Backups">
        <div className={detail.cardHeading}>
          <h3>Backups</h3>
          <p className={`${styles.description} ${detail.backupDescription}`}>
            Stored in <code>{backupDirectory}</code>. Every snapshot is
            verified. Azusa takes one automatically on the first start of each
            day, and again before any database update. It keeps the last{' '}
            {retention.maxAutomatic} automatic ones. Manual snapshots stay until
            you delete them.
          </p>
        </div>
        {backups.length ? (
          <div className={styles.tableWrap}>
            <table className={detail.backupTable}>
              <colgroup>
                <col />
                <col className={detail.kindColumn} />
                <col className={detail.takenColumn} />
              </colgroup>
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
                      <span
                        className={detail.backupKind}
                        data-kind={backup.kind}
                      >
                        {backup.kind === 'automatic' ? 'Automatic' : 'Manual'}
                      </span>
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
          <p className={styles.description}>No verified backups yet.</p>
        )}
        {startupMessage && (
          <p className={detail.startupNotice}>
            <KumikoIcon name="info" size={16} color="#67635C" />
            <span>{startupMessage}</span>
          </p>
        )}
      </section>
      <section
        className={`${styles.card} ${detail.responsiveCard}`}
        aria-label="Back up or restore"
      >
        <div className={detail.cardHeading}>
          <h3>Back up or restore</h3>
          <p className={styles.description}>
            Run these commands from a terminal in the Azusa project directory.
            Stop Azusa before creating a manual backup or replacing the active
            database.
          </p>
        </div>
        <dl className={detail.commands}>
          <div>
            <dt>Manual backup</dt>
            <dd>
              <code>{cliCommands.backup}</code>
            </dd>
          </div>
          <div>
            <dt>Restore a snapshot</dt>
            <dd>
              <code>{cliCommands.activeRestore}</code>
            </dd>
          </div>
          <div>
            <dt>Verify a backup with a sibling restore</dt>
            <dd>
              <code>{cliCommands.verifyRestore}</code>
            </dd>
          </div>
        </dl>
        <p className={detail.restoreNotice}>
          <KumikoIcon name="info" size={16} color="#67635C" />
          <span>
            Pick a known-good snapshot. The newest startup snapshot may already
            contain the problem. Azusa keeps the replaced database as{' '}
            <code>db-replaced-…</code> next to it. See the recovery runbook in{' '}
            <code>docs/operations/database-and-recovery.md</code> first.
          </span>
        </p>
      </section>
    </>
  );
}
