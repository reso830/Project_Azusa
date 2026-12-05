'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { getAboutMetadata } from '@/application/settings/backup-data-service';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './shell.module.css';

type Metadata = Awaited<ReturnType<typeof getAboutMetadata>>;

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Metadata>();
  const [error, setError] = useState(false);
  const [copy, setCopy] = useState('');
  function close() {
    dialog.current?.close();
    onClose();
  }

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const request = new AbortController();
    void fetch('/api/about', { cache: 'no-store', signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('About unavailable');
        setData(await response.json());
      })
      .catch(() => {
        if (!request.signal.aborted) setError(true);
      });
    return () => {
      request.abort();
      modal.close();
    };
  }, []);

  async function copyPath(path: string) {
    try {
      await navigator.clipboard.writeText(path);
      setCopy('Copied');
    } catch {
      setCopy('Could not copy. Select the path to copy it manually.');
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.aboutDialog}
      aria-labelledby="about-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            close();
        }
      }}
    >
      <h2 id="about-title">About</h2>
      <div className={styles.aboutBody}>
        <Image
          src="/assets/azusa-logo-256.png"
          width={166}
          height={166}
          alt="Azusa"
          unoptimized
        />
        <div>
          {error ? (
            <p role="alert">About information is unavailable.</p>
          ) : !data ? (
            <p role="status">Loading…</p>
          ) : (
            <>
              <p className={styles.aboutVersion}>
                Azusa {data.appVersion} <span>Build {data.buildId}</span>
              </p>
              <p>{data.tagline}</p>
              <dl className={styles.aboutMetadata}>
                <dt>Database</dt>
                <dd>
                  <code title={data.databasePath}>{data.databasePath}</code>
                  <button
                    type="button"
                    aria-label="Copy database path"
                    onClick={() => void copyPath(data.databasePath)}
                  >
                    <KumikoIcon name="copy-link" size={14} />
                  </button>
                </dd>
                <dt>Last backup</dt>
                <dd className={styles.aboutBackup}>
                  {data.lastBackup ? (
                    <time
                      dateTime={data.lastBackup.createdAt}
                      title={new Date(
                        data.lastBackup.createdAt,
                      ).toLocaleString()}
                    >
                      {new Date(data.lastBackup.createdAt).toLocaleString(
                        undefined,
                        {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        },
                      )}
                    </time>
                  ) : (
                    <span>No backups yet</span>
                  )}
                  <span aria-hidden="true">·</span>
                  <Link href="/settings/app/backup-and-data" onClick={close}>
                    Backup and data
                  </Link>
                </dd>
              </dl>
              {copy && (
                <p role="status" className={styles.aboutCopy}>
                  {copy}
                </p>
              )}
            </>
          )}
        </div>
      </div>
      <div className={styles.aboutActions}>
        <button type="button" onClick={close}>
          Close
        </button>
      </div>
    </dialog>
  );
}
