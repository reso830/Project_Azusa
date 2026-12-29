'use client';

import { useRef, useState } from 'react';
import { BlockedButton } from '../hint/Hint';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api, ApiRequestError, MutationDialog } from '../organization/controls';
import w from '../work-items/work-items.module.css';
import {
  DateField,
  NeedFields,
  OrderClash,
  otherSide,
  PickedCard,
  CandidateOption,
  useCandidates,
  SearchInput,
  Side,
  SwapDivider,
  usePairCheck,
  useSearch,
  WorkItemSide,
} from './DependencyFields';
import { useExternalTiming } from './dependency-timing';
import s from './dependencies.module.css';
import type { Direction, Endpoint, ExternalRecord } from './types';

const noNeed = { title: '', provider: '', contact: '' };

export function AddDependencyDialog({
  trainId,
  thisItem,
  scope,
  fromBrief = false,
  close,
  saved,
}: {
  trainId: string;
  // The Work Item that opened the dialog. It can be swapped but not removed.
  thisItem?: Endpoint;
  scope?: { teamId: string; piId: string };
  fromBrief?: boolean;
  close: () => void;
  saved: () => void;
}) {
  const [external, setExternal] = useState(fromBrief);
  const [items, setItems] = useState<Record<Direction, Endpoint | null>>({
    predecessor: thisItem ?? null,
    successor: null,
  });
  // The side held by the outside party when External is chosen.
  const [outside, setOutside] = useState<Direction>('predecessor');
  const [record, setRecord] = useState<ExternalRecord | null>(null);
  const [need, setNeed] = useState<typeof noNeed | null>(null);
  const [date, setDate] = useState('');
  const [q, setQ] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const reversing = external && record && record.direction !== outside;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const timing = useExternalTiming();

  const query = external && !record && !need ? (q?.trim() ?? null) : null;
  const needs = useSearch<ExternalRecord>(
    query !== null
      ? '/api/external-dependencies?' +
          new URLSearchParams({ trainId, q: query })
      : null,
  );
  const inside = otherSide(outside);
  const item = items[inside];
  // Board mirrors are work items, even when they appear in the external lane.
  const work = useCandidates(query, outside, item, scope);
  const search = {
    rows: needs.rows && work.rows ? [...needs.rows, ...work.rows] : undefined,
    failed: needs.failed || work.failed,
    retry: () => {
      needs.retry();
      work.retry();
    },
  };
  const pair = usePairCheck(
    external ? null : items.predecessor,
    external ? null : items.successor,
  );
  const linked = (r: ExternalRecord) =>
    r.linkedWorkItems.some((i) => i.id === item?.id);
  const issue = external
    ? item && item.trainId !== trainId
      ? 'Choose a work item in this ART.'
      : record && linked(record)
        ? 'These two are already linked.'
        : undefined
    : pair.issue;
  const outsideReady = record || (need?.title.trim() && need.provider.trim());
  const missing = external
    ? !outsideReady && !item
      ? `Pick or add an outside need, and choose a ${inside}`
      : !outsideReady
        ? need
          ? 'Fill in What’s needed and Provider'
          : 'Pick or add an outside need'
        : !item
          ? `Choose a ${inside}`
          : null
    : !items.predecessor && !items.successor
      ? 'Choose a predecessor and a successor'
      : !items.predecessor
        ? 'Choose a predecessor'
        : !items.successor
          ? 'Choose a successor'
          : null;
  const clash = external
    ? !!item &&
      !!outsideReady &&
      timing({
        trainId,
        direction: outside,
        date,
        items: [...(record?.linkedWorkItems ?? []), item],
        record: record ?? undefined,
      }) === 'late'
    : pair.late;

  function choose(next: boolean) {
    setExternal(next);
    setError('');
    // Keep a lone work item visible: External takes the other side.
    if (next && !items[inside] && items[outside])
      setItems({ ...items, [inside]: items[outside], [outside]: null });
    else if (next && thisItem && items[outside]?.id === thisItem.id)
      setItems({
        predecessor: items.successor,
        successor: items.predecessor,
      });
  }
  function drop() {
    if (record) setDate('');
    setRecord(null);
  }
  function swap() {
    setItems({ predecessor: items.successor, successor: items.predecessor });
    if (!external) return;
    setOutside(inside);
    setQ(null);
    drop();
  }
  async function submit() {
    const briefContext = fromBrief ? scope : undefined;
    if (!external)
      await api('/api/dependencies', undefined, 'POST', {
        fromWorkItemId: items.predecessor!.id,
        toWorkItemId: items.successor!.id,
        briefContext,
      });
    else if (record)
      await api(
        `/api/external-dependencies/${record.id}/links`,
        undefined,
        'POST',
        {
          workItemId: item!.id,
          expectedMutationVersion: record.mutationVersion,
          ...(reversing && {
            flipDirectionConfirmed: true,
            expectedLinkedWorkItemIds: record.linkedWorkItems.map((i) => i.id),
          }),
          briefContext,
        },
      );
    else
      await api('/api/external-dependencies', undefined, 'POST', {
        trainId,
        title: need!.title.trim(),
        provider: need!.provider.trim(),
        contact: need!.contact.trim() || null,
        expectedDate: date || null,
        direction: outside,
        workItemIds: [item!.id],
        briefContext,
      });
    saved();
  }

  const blocked =
    missing ??
    issue ??
    (reversing && !confirmed ? 'Confirm the direction change first' : null);
  const outsideSide = (
    <Side side={outside}>
      {record ? (
        <PickedCard
          clearLabel={'Clear ' + outside}
          clear={drop}
          end={record.landingSprintName}
        >
          <KumikoIcon
            name="dependency-external"
            size={18}
            color="#67635C"
            label="Outside Azusa"
          />
          <span className={s.pickedText}>
            <span>
              <span title={record.title}>{record.title}</span>
            </span>
            <small>{record.provider}</small>
          </span>
        </PickedCard>
      ) : need ? (
        <NeedFields value={need} change={setNeed}>
          <button
            type="button"
            className={s.textButton}
            onClick={() => setNeed(null)}
          >
            Pick an existing one instead
          </button>
        </NeedFields>
      ) : (
        <>
          <button
            type="button"
            className={s.textButton}
            onClick={() => setNeed({ ...noNeed, title: query ?? '' })}
          >
            <KumikoIcon name="add" size={15} />
            New outside need
          </button>
          <SearchInput
            value={q ?? ''}
            label="Search outside needs"
            placeholder="Search outside needs or work items"
            change={(text) => setQ(text || null)}
            browse={() => setQ('')}
            resultsLabel="Outside needs and work items"
            search={search}
          >
            {(r) => {
              if ('workItemKey' in r)
                return (
                  <CandidateOption
                    key={r.id}
                    candidate={r}
                    showTeam
                    pick={(next) => {
                      choose(false);
                      setItems({ ...items, [outside]: next });
                      setQ(null);
                    }}
                  />
                );
              const keys = r.linkedWorkItems.map((i) => i.workItemKey);
              return (
                <button
                  key={r.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  disabled={linked(r)}
                  onClick={() => {
                    setConfirmed(false);
                    setRecord(r);
                    setDate(r.expectedDate ?? '');
                  }}
                >
                  <KumikoIcon
                    name="dependency-external"
                    size={18}
                    color="#67635C"
                  />
                  <span className={s.resultText}>
                    <span>
                      <b>{r.provider}</b> · {r.title}
                    </span>
                    <small>
                      {keys.length
                        ? (r.direction === 'successor' ? 'Waits on ' : 'For ') +
                          keys.join(', ')
                        : 'Not linked to a work item'}
                    </small>
                  </span>
                  <span>
                    {linked(r)
                      ? 'Already linked'
                      : r.direction !== outside
                        ? 'Reverses direction'
                        : (r.landingSprintName ?? 'No Sprint')}
                  </span>
                </button>
              );
            }}
          </SearchInput>
        </>
      )}
    </Side>
  );
  const side = (name: Direction) =>
    external && name === outside ? (
      outsideSide
    ) : (
      <WorkItemSide
        key={name}
        side={name}
        item={items[name]}
        locked={!!thisItem && items[name]?.id === thisItem.id}
        other={external ? null : items[otherSide(name)]}
        trainId={external ? trainId : undefined}
        scope={scope}
        change={(next) => setItems({ ...items, [name]: next })}
      />
    );
  const label = external
    ? outside === 'predecessor'
      ? 'Predecessor is'
      : 'Successor is'
    : 'Predecessor is';

  return (
    <MutationDialog
      title="Add dependency"
      busy={busy}
      close={() => !writing.current && close()}
      className={s.dialog}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (writing.current || blocked || pair.checking) return;
          writing.current = true;
          setBusy(true);
          setError('');
          try {
            await submit();
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : 'The dependency could not be saved.',
            );
            // The picked need changed since the search: search for it again.
            if (
              record &&
              cause instanceof ApiRequestError &&
              [404, 409].includes(cause.status)
            )
              drop();
          } finally {
            writing.current = false;
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <div className={s.side}>
            <span className={s.label}>{label}</span>
            <div
              role="radiogroup"
              aria-label={label}
              className={s.segmented}
              onKeyDown={(event) => {
                if (!/^Arrow/.test(event.key)) return;
                event.preventDefault();
                choose(!external);
                event.currentTarget
                  .querySelector<HTMLElement>('[aria-checked="false"]')
                  ?.focus();
              }}
            >
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  role="radio"
                  aria-checked={external === value}
                  tabIndex={external === value ? 0 : -1}
                  onClick={() => external !== value && choose(value)}
                >
                  {value ? 'External' : 'A work item'}
                </button>
              ))}
            </div>
          </div>
          {side('predecessor')}
          <SwapDivider
            tip={
              !external
                ? undefined
                : outside === 'predecessor'
                  ? 'Swap: the outside party waits on this work item'
                  : 'Swap: this work item waits on the outside party'
            }
            swap={swap}
          />
          {side('successor')}
          {external && (
            <DateField
              outside={outside}
              value={date}
              disabled={!!record}
              change={setDate}
            />
          )}
          {reversing && (
            <label className={s.reverse}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              <span>
                Reverse this dependency for{' '}
                {record.linkedWorkItems.map((i) => i.workItemKey).join(', ') ||
                  'the outside party'}
                .
                {record.status === 'arrived' &&
                  ' It will no longer be marked Arrived.'}
              </span>
            </label>
          )}
          {!missing && issue ? (
            <p role="alert" className={w.error}>
              {issue}
            </p>
          ) : (
            clash && <OrderClash />
          )}
          {error && (
            <p role="alert" className={w.error}>
              {error}
            </p>
          )}
          <footer className={w.dialogFooter}>
            <button type="button" className={w.quiet} onClick={close}>
              Cancel
            </button>
            <BlockedButton
              type="submit"
              className={w.primary}
              blocked={blocked}
              waiting={pair.checking}
            >
              {busy ? 'Saving…' : 'Add dependency'}
            </BlockedButton>
          </footer>
        </fieldset>
      </form>
    </MutationDialog>
  );
}
