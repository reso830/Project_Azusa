'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, MutationDialog } from '../organization/controls';
import w from '../work-items/work-items.module.css';
import {
  SprintSelect,
  type ExternalRecord,
  type SprintOption,
} from './AddDependencyDialog';
import { DeleteExternalDependencyDialog } from './DeleteExternalDependencyDialog';
import s from './dependencies.module.css';

const text = (form: FormData, name: string) =>
  String(form.get(name) ?? '').trim() || null;

export function EditExternalDependencyModal({
  externalDependencyId,
  trainId,
  sprints,
  timeZone,
  close,
  saved,
}: {
  externalDependencyId: string;
  trainId: string;
  sprints: readonly SprintOption[];
  timeZone: string;
  close: () => void;
  saved: () => void;
}) {
  const [record, setRecord] = useState<ExternalRecord | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const writing = useRef(false);
  const read = useCallback(async () => {
    const { externalDependencies } = await api<{
      externalDependencies: ExternalRecord[];
    }>(
      `/api/external-dependencies?trainId=${trainId}&tz=${encodeURIComponent(timeZone)}`,
    );
    return (
      externalDependencies.find((r) => r.id === externalDependencyId) ?? null
    );
  }, [externalDependencyId, trainId, timeZone]);
  const load = async () => setRecord(await read());
  useEffect(() => {
    let live = true;
    read().then(
      (r) => live && setRecord(r),
      () => live && setRecord(null),
    );
    return () => {
      live = false;
    };
  }, [read]);

  async function run(path: string, method: string, body?: object) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await api(path, undefined, method, body);
      saved();
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'The change was not saved.',
      );
      await load().catch(() => {});
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const path = `/api/external-dependencies/${externalDependencyId}`;
  const version = record?.mutationVersion;

  if (deleting && record)
    return (
      <DeleteExternalDependencyDialog
        record={record}
        refresh={load}
        close={() => setDeleting(false)}
        deleted={() => {
          saved();
          close();
        }}
      />
    );
  return (
    <MutationDialog
      title="Edit external dependency"
      busy={busy}
      close={() => !writing.current && close()}
      className={w.actionDialog}
    >
      {record === undefined ? (
        <p role="status">Loading…</p>
      ) : record === null ? (
        <>
          <p role="alert">This external dependency no longer exists.</p>
          <footer className={w.dialogFooter}>
            <button type="button" className={w.quiet} onClick={close}>
              Close
            </button>
          </footer>
        </>
      ) : (
        <form
          key={record.mutationVersion}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void run(path, 'PATCH', {
              expectedMutationVersion: version,
              title: text(form, 'title'),
              provider: text(form, 'provider'),
              contact: text(form, 'contact'),
              expectedDate: text(form, 'expectedDate'),
              landingSprintId: text(form, 'landingSprintId'),
              note: text(form, 'note'),
            });
          }}
        >
          <fieldset disabled={busy}>
            <p>
              <span className={s.pill} data-tone={record.calendarStatus.tone}>
                {record.calendarStatus.label}
              </span>{' '}
              <button
                type="button"
                className={s.add}
                onClick={() =>
                  void run(path, 'PATCH', {
                    expectedMutationVersion: version,
                    status:
                      record.status === 'arrived' ? 'upcoming' : 'arrived',
                  })
                }
              >
                {record.status === 'arrived'
                  ? 'Reopen as upcoming'
                  : 'Mark arrived'}
              </button>
            </p>
            <label className={s.field}>
              What
              <input
                name="title"
                required
                maxLength={160}
                defaultValue={record.title}
              />
            </label>
            <div className={s.pair}>
              <label className={s.field}>
                Who owns it
                <input
                  name="provider"
                  required
                  maxLength={120}
                  defaultValue={record.provider}
                />
              </label>
              <label className={s.field}>
                Contact
                <input
                  name="contact"
                  maxLength={200}
                  defaultValue={record.contact ?? ''}
                />
              </label>
            </div>
            <div className={s.pair}>
              <label className={s.field}>
                Expected by
                <input
                  name="expectedDate"
                  type="date"
                  defaultValue={record.expectedDate ?? ''}
                />
              </label>
              <SprintSelect
                sprints={sprints}
                empty="Not set"
                value={record.landingSprintId}
                current={
                  record.landingSprintId
                    ? {
                        id: record.landingSprintId,
                        name: record.landingSprintName ?? 'Current Sprint',
                      }
                    : null
                }
              />
            </div>
            <label className={s.field}>
              Note
              <input
                name="note"
                maxLength={2000}
                defaultValue={record.note ?? ''}
              />
            </label>
            <div className={s.field}>
              Linked work items
              <ul className={s.linked}>
                {record.linkedWorkItems.map((i) => (
                  <li key={i.id}>
                    <span>
                      {i.workItemKey} · {i.title}
                      {i.isRemoved && ' (Removed)'}
                    </span>
                    <button
                      type="button"
                      aria-label={`Unlink ${i.workItemKey}`}
                      onClick={() =>
                        void run(`${path}/links/${i.id}`, 'DELETE')
                      }
                    >
                      Unlink
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {error && (
              <p role="alert" className={w.error}>
                {error}
              </p>
            )}
            <footer className={w.dialogFooter}>
              <button
                type="button"
                className={w.danger}
                onClick={() => setDeleting(true)}
              >
                Delete
              </button>
              <span style={{ flex: 1 }} />
              <button type="button" className={w.quiet} onClick={close}>
                Close
              </button>
              <button type="submit" className={w.primary}>
                {busy ? 'Saving…' : 'Save'}
              </button>
            </footer>
          </fieldset>
        </form>
      )}
    </MutationDialog>
  );
}
