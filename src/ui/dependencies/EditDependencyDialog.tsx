'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { api, ApiRequestError, MutationDialog } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import w from '../work-items/work-items.module.css';
import { DeleteDependencyDialog, keyList } from './DeleteDependencyDialog';
import {
  DateField,
  ItemCard,
  NeedFields,
  OrderClash,
  otherSide,
  Side,
  SwapDivider,
  usePairCheck,
  WorkItemSide,
} from './DependencyFields';
import { timingPills, useExternalTiming } from './dependency-timing';
import s from './dependencies.module.css';
import type {
  DependencyRef,
  Direction,
  Endpoint,
  ExternalRecord,
  InternalRecord,
} from './types';

type InternalEnds = { fromWorkItemId: string; toWorkItemId: string };
const unsaved = 'Save or cancel your changes first';

// A work item detail carries its links and their risks, so no separate read is needed.
async function readInternal(
  ref: Extract<DependencyRef, { kind: 'internal' }>,
  signal?: AbortSignal,
): Promise<InternalRecord | null> {
  const read = (id: string) =>
    api<WorkItemDetail>(`/api/work-items/${id}`, signal);
  for (const id of [ref.fromWorkItemId, ref.toWorkItemId]) {
    const item = await read(id).catch((cause) => {
      if (cause instanceof ApiRequestError && cause.status === 404) return null;
      throw cause;
    });
    if (!item) continue;
    const { predecessors, successors } = item.dependencies;
    for (const [rows, itemIsFrom] of [
      [successors, true],
      [predecessors, false],
    ] as const) {
      const link = rows.find((d) => d.dependencyId === ref.id);
      if (!link) continue;
      const other = await read(link.workItem.id);
      return {
        id: ref.id,
        from: itemIsFrom ? item : other,
        to: itemIsFrom ? other : item,
        name: link.name,
        displayName: link.displayName,
        linkedRisks: link.linkedRisks,
      };
    }
  }
  return null;
}

export function EditDependencyDialog({
  dependency,
  close,
  saved,
}: {
  dependency: DependencyRef;
  close: () => void;
  saved: () => void;
}) {
  const { timeZone } = useOrganizationContext();
  const [record, setRecord] = useState<
    InternalRecord | ExternalRecord | null
  >();
  // Remounts the form so it starts again from what was read.
  const [revision, setRevision] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);
  // The caller rebuilds the reference on each render: key the read on its values.
  const key = JSON.stringify(dependency);
  const read = useCallback(
    async (signal?: AbortSignal, ends?: InternalEnds) => {
      const ref = JSON.parse(key) as DependencyRef;
      if (ref.kind === 'internal')
        return readInternal({ ...ref, ...ends }, signal);
      const { externalDependencies } = await api<{
        externalDependencies: ExternalRecord[];
      }>(
        '/api/external-dependencies?' +
          new URLSearchParams({ trainId: ref.trainId, tz: timeZone }),
        signal,
      );
      return externalDependencies.find((r) => r.id === ref.id) ?? null;
    },
    [key, timeZone],
  );
  // Another session may have moved both ends: a 409 says where they are now.
  const load = async (cause?: unknown) => {
    // The page behind shows the old links too.
    if (cause) saved();
    const now = (
      cause instanceof ApiRequestError ? cause.details[0] : undefined
    ) as
      | { currentFromWorkItemId?: string; currentToWorkItemId?: string }
      | undefined;
    const next = await read(
      undefined,
      now?.currentFromWorkItemId && now.currentToWorkItemId
        ? {
            fromWorkItemId: now.currentFromWorkItemId,
            toWorkItemId: now.currentToWorkItemId,
          }
        : record && 'from' in record
          ? { fromWorkItemId: record.from.id, toWorkItemId: record.to.id }
          : undefined,
    );
    setRecord(next);
    setRevision((n) => n + 1);
  };
  useEffect(() => {
    const a = new AbortController();
    read(a.signal).then(
      (r) => !a.signal.aborted && setRecord(r),
      (cause) => !a.signal.aborted && setError((cause as Error).message),
    );
    return () => a.abort();
  }, [read]);

  async function patch(body: object, done?: () => void) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await api(
        dependency.kind === 'internal'
          ? `/api/dependencies/${dependency.id}`
          : `/api/external-dependencies/${dependency.id}`,
        undefined,
        'PATCH',
        body,
      );
      saved();
      if (done) done();
      else await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'The change was not saved.',
      );
      // Someone else changed it: start again from the current record.
      if (cause instanceof ApiRequestError && [404, 409].includes(cause.status))
        await load(cause).catch(() => {});
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  if (deleting && record)
    return (
      <DeleteDependencyDialog
        target={record}
        refresh={load}
        close={() => setDeleting(false)}
        deleted={() => {
          saved();
          close();
        }}
      />
    );
  if (!record)
    return (
      <MutationDialog
        title="Edit dependency"
        busy={false}
        close={close}
        className={s.dialog}
      >
        <fieldset>
          {error ? (
            <p role="alert">{error}</p>
          ) : record === null ? (
            <p role="alert">
              This dependency changed or was deleted. Refresh the page.
            </p>
          ) : (
            <p role="status">Loading…</p>
          )}
          <footer className={w.dialogFooter}>
            <button type="button" className={w.quiet} onClick={close}>
              Close
            </button>
          </footer>
        </fieldset>
      </MutationDialog>
    );
  const shared: FormProps = {
    busy,
    error,
    close: () => !writing.current && close(),
    remove: () => {
      setError('');
      setDeleting(true);
    },
    save: (body) => void patch(body, close),
  };
  return 'from' in record ? (
    <InternalForm key={revision} record={record} {...shared} />
  ) : (
    <ExternalForm
      key={revision}
      record={record}
      {...shared}
      setStatus={(status) =>
        void patch({ expectedMutationVersion: record.mutationVersion, status })
      }
    />
  );
}

type FormProps = {
  busy: boolean;
  error: string;
  close: () => void;
  remove: () => void;
  save: (body: object) => void;
};

function Frame({
  title = 'Edit dependency',
  action,
  dirty,
  blocked,
  checking,
  submit,
  busy,
  error,
  close,
  remove,
  children,
}: Omit<FormProps, 'save'> & {
  title?: ReactNode;
  action?: ReactNode;
  dirty: boolean;
  blocked: string | null;
  checking?: boolean;
  submit: () => void;
  children: ReactNode;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  // Runs after showModal, which would otherwise focus the first glossary term.
  useEffect(() => cancel.current?.focus(), []);
  return (
    <MutationDialog
      title={title}
      busy={busy}
      close={close}
      className={s.dialog}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (dirty && !blocked && !checking) submit();
          else if (!dirty) close();
        }}
      >
        <fieldset disabled={busy}>
          {action}
          {children}
          {error && (
            <p role="alert" className={w.error}>
              {error}
            </p>
          )}
          <footer className={w.dialogFooter}>
            <button
              type="button"
              className={s.delete}
              disabled={dirty}
              title={dirty ? unsaved : undefined}
              onClick={remove}
            >
              Delete dependency
            </button>
            <button
              type="button"
              ref={cancel}
              className={w.quiet}
              onClick={close}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={w.primary}
              disabled={!!blocked || checking}
              title={blocked ?? undefined}
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
          </footer>
        </fieldset>
      </form>
    </MutationDialog>
  );
}

function InternalForm({
  record,
  save,
  ...frame
}: FormProps & { record: InternalRecord }) {
  const [items, setItems] = useState<Record<Direction, Endpoint | null>>({
    predecessor: record.from,
    successor: record.to,
  });
  const [name, setName] = useState(record.name ?? '');
  const { predecessor: from, successor: to } = items;
  const moved = from?.id !== record.from.id || to?.id !== record.to.id;
  const renamed = name.trim() !== (record.name ?? '');
  const pair = usePairCheck(from, to, record.id);
  // An unchanged link may touch a Removed item, which the search leaves out.
  const issue = moved ? pair.issue : undefined;
  const missing = !from
    ? 'Choose a predecessor'
    : !to
      ? 'Choose a successor'
      : null;
  const side = (name: Direction) => (
    <WorkItemSide
      key={name}
      side={name}
      item={items[name]}
      other={items[otherSide(name)]}
      excludeDependencyId={record.id}
      change={(next) => setItems({ ...items, [name]: next })}
    />
  );
  return (
    <Frame
      {...frame}
      dirty={moved || renamed}
      blocked={missing ?? issue ?? null}
      checking={moved && pair.checking}
      submit={() =>
        save({
          expectedFromWorkItemId: record.from.id,
          expectedToWorkItemId: record.to.id,
          ...(moved && { fromWorkItemId: from!.id, toWorkItemId: to!.id }),
          ...(renamed && { name: name.trim() || null }),
        })
      }
    >
      {side('predecessor')}
      <SwapDivider
        swap={() => setItems({ predecessor: to, successor: from })}
      />
      {side('successor')}
      <label className={s.field}>
        <span>
          Display name <small>· optional</small>
        </span>
        <input
          value={name}
          maxLength={160}
          placeholder={from ? `${from.workItemKey} ${from.title}` : undefined}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {!missing && issue ? (
        <p role="alert" className={w.error}>
          {issue}
        </p>
      ) : (
        pair.late && <OrderClash />
      )}
    </Frame>
  );
}

function ExternalForm({
  record,
  save,
  setStatus,
  ...frame
}: FormProps & {
  record: ExternalRecord;
  setStatus: (status: ExternalRecord['status']) => void;
}) {
  const [need, setNeed] = useState({
    title: record.title,
    provider: record.provider,
    contact: record.contact ?? '',
  });
  const [date, setDate] = useState(record.expectedDate ?? '');
  const [outside, setOutside] = useState(record.direction);
  const [unlinked, setUnlinked] = useState<string[]>([]);
  const evaluate = useExternalTiming();
  const items = record.linkedWorkItems.filter((i) => !unlinked.includes(i.id));
  const swapped = outside !== record.direction;
  const title = need.title.trim();
  const provider = need.provider.trim();
  const contact = need.contact.trim() || null;
  const changes = {
    ...(title !== record.title && { title }),
    ...(provider !== record.provider && { provider }),
    ...(contact !== record.contact && { contact }),
    // Sending a date recalculates the landing Sprint, so only send a new one.
    ...(date !== (record.expectedDate ?? '') && { expectedDate: date || null }),
    ...(unlinked.length && { unlinkWorkItemIds: unlinked }),
    ...(swapped && {
      direction: outside,
      expectedLinkedWorkItemIds: record.linkedWorkItems.map((i) => i.id),
    }),
  };
  const dirty = Object.keys(changes).length > 0;
  const timing = evaluate({
    trainId: record.trainId,
    direction: outside,
    date,
    items,
    record,
  });
  const [tone, label] =
    outside === 'successor'
      ? [timingPills[timing][1], timingPills[timing][0]]
      : [record.calendarStatus.tone, record.calendarStatus.label];
  const inside = otherSide(outside);
  const arrived = record.status === 'arrived';
  const outsideSide = (
    <Side side={outside}>
      <NeedFields value={need} change={setNeed} />
    </Side>
  );
  const insideSide = (
    <Side side={inside}>
      {items.length ? (
        <div className={s.linked}>
          {items.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              tip="Unlink"
              clearLabel={'Unlink ' + item.workItemKey}
              clear={() => setUnlinked([...unlinked, item.id])}
            />
          ))}
        </div>
      ) : (
        <p className={s.empty}>
          No linked work items. This need stays available to link again.
        </p>
      )}
    </Side>
  );
  return (
    <Frame
      {...frame}
      title={
        <>
          Edit dependency{' '}
          <span className={s.tint} data-tone={tone}>
            {label}
          </span>
        </>
      }
      dirty={dirty}
      blocked={title && provider ? null : 'Fill in What’s needed and Provider'}
      submit={() =>
        save({ expectedMutationVersion: record.mutationVersion, ...changes })
      }
      action={
        outside === 'predecessor' &&
        !swapped && (
          <button
            type="button"
            className={s.status}
            disabled={dirty}
            title={dirty ? unsaved : undefined}
            onClick={() => setStatus(arrived ? 'upcoming' : 'arrived')}
          >
            {arrived ? 'Reopen as upcoming' : 'Mark arrived'}
          </button>
        )
      }
    >
      {outside === 'predecessor' ? outsideSide : insideSide}
      <SwapDivider
        tip="Swap reverses this for every linked work item"
        swap={() => setOutside(inside)}
      />
      {outside === 'predecessor' ? insideSide : outsideSide}
      <DateField outside={outside} value={date} change={setDate} />
      {swapped && (
        <p role="status" className={w.dialogNotice}>
          {items.length > 0
            ? `Saving reverses this dependency for ${keyList(items)}.`
            : 'Saving reverses this dependency.'}
          {arrived && ' It goes back to Upcoming.'}
        </p>
      )}
      {timing === 'late' && <OrderClash />}
    </Frame>
  );
}
