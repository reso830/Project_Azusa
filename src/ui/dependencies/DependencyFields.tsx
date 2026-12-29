'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api } from '../organization/controls';
import { Floating } from '../pi-brief/BriefFields';
import s from './dependencies.module.css';
import type { Candidate, Direction, Endpoint, NewNeed } from './types';

const names = { predecessor: 'Predecessor', successor: 'Successor' } as const;
export const otherSide = (side: Direction): Direction =>
  side === 'predecessor' ? 'successor' : 'predecessor';

// Abort the previous search whenever the query inputs change.
export function useSearch<T>(path: string | null) {
  const [found, setFound] = useState<{ path: string; rows?: T[] }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const done = (rows?: T[]) =>
      !controller.signal.aborted && setFound({ path, rows });
    const timer = setTimeout(() => {
      api<Record<string, T[]>>(path, controller.signal).then(
        (r) => done(Object.values(r)[0] ?? []),
        () => done(),
      );
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
      // Coming back to the same search must not show old rows.
      setFound(undefined);
    };
  }, [path, attempt]);
  const current = found?.path === path ? found : undefined;
  return {
    rows: current?.rows,
    failed: !!current && !current.rows,
    retry: () => setAttempt((n) => n + 1),
  };
}

export function usePairCheck(
  from: Endpoint | null,
  to: Endpoint | null,
  excludeDependencyId?: string,
) {
  const { rows, failed } = useSearch<Candidate>(
    from && to && from.id !== to.id
      ? '/api/dependencies/candidates?' +
          new URLSearchParams({
            workItemId: to.id,
            role: 'predecessor',
            q: from.workItemKey,
            limit: '50',
            ...(excludeDependencyId && { excludeDependencyId }),
          })
      : null,
  );
  const match = rows?.find((c) => c.id === from?.id);
  if (!from || !to) return { late: false };
  return {
    // When the check itself fails, let the save run the same validation.
    checking: from.id !== to.id && !rows && !failed,
    late: Boolean(match?.timingAdvisory),
    issue:
      from.id === to.id
        ? 'A work item cannot depend on itself.'
        : !rows
          ? undefined
          : !match
            ? 'This work item cannot be linked.'
            : match.alreadyLinked
              ? 'These two are already linked.'
              : match.wouldCreateCycle
                ? 'This link would create a cycle, including through removed work items.'
                : undefined,
  };
}

export function Side({
  side,
  children,
}: {
  side: Direction;
  children: ReactNode;
}) {
  return (
    <div className={s.side} role="group" aria-label={names[side]}>
      <span className={s.label}>
        <GlossaryTerm termId={side}>{names[side]}</GlossaryTerm>
      </span>
      {children}
    </div>
  );
}

function FeatureChip({ item }: { item: Endpoint }) {
  if (!item.featureKey) return null;
  return (
    <span className={s.chip}>
      {item.featureColorToken && (
        <i
          aria-hidden="true"
          style={{
            background: getFeaturePastel(item.featureColorToken).swatch,
          }}
        />
      )}
      <span>
        {item.featureKey} {item.featureName}
      </span>
    </span>
  );
}

export function PickedCard({
  children,
  end,
  clearLabel,
  tip = 'Clear',
  clear,
  focusClear,
}: {
  children: ReactNode;
  end?: ReactNode;
  clearLabel?: string;
  tip?: string;
  clear?: () => void;
  focusClear?: boolean;
}) {
  return (
    <div className={s.picked}>
      {children}
      <span className={s.sprint}>{end}</span>
      {clear && (
        <button
          type="button"
          aria-label={clearLabel}
          title={tip}
          autoFocus={focusClear}
          onClick={clear}
        >
          <KumikoIcon name="close" size={14} />
        </button>
      )}
    </div>
  );
}

export function ItemCard({
  item,
  ...card
}: { item: Endpoint } & Omit<
  Parameters<typeof PickedCard>[0],
  'children' | 'end'
>) {
  return (
    <PickedCard {...card} end={item.sprintName ?? 'Backlog'}>
      <span className={s.pickedText}>
        <span>
          <b>{item.workItemKey}</b>
          <span title={item.title}>{item.title}</span>
          {item.isRemoved && <em>Removed</em>}
        </span>
        <FeatureChip item={item} />
      </span>
    </PickedCard>
  );
}

export function SearchInput<T>({
  browse,
  value,
  label,
  placeholder,
  autoFocus,
  change,
  search,
  children,
  resultsLabel,
}: {
  value: string;
  label: string;
  placeholder: string;
  autoFocus?: boolean;
  change: (value: string) => void;
  search?: ReturnType<typeof useSearch<T>>;
  browse?: () => void;
  children?: (row: T) => ReactNode;
  resultsLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (
          e.key === 'Escape' &&
          open &&
          (value || search?.rows || search?.failed)
        ) {
          e.preventDefault();
          e.stopPropagation();
          input.current?.focus();
          setOpen(false);
        }
      }}
    >
      <label className={s.search}>
        <KumikoIcon name="search" size={15} color="#67635C" />
        <input
          ref={input}
          type="search"
          aria-label={label}
          placeholder={placeholder}
          value={value}
          autoFocus={autoFocus}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onDoubleClick={() => {
            if (!value.trim()) {
              browse?.();
              setOpen(true);
            }
          }}
          onChange={(e) => {
            setOpen(true);
            change(e.target.value);
          }}
          onKeyDown={(e) => {
            // Enter must not submit the form around a search.
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
      </label>
      {open && search && children && (search.rows || search.failed) && (
        <Floating onMouseDown={(event) => event.preventDefault()}>
          {search.failed ? (
            <p className={s.empty} role="alert">
              Search failed.{' '}
              <button
                type="button"
                className={s.textButton}
                onClick={() => {
                  input.current?.focus();
                  search.retry();
                }}
              >
                Try again
              </button>
            </p>
          ) : search.rows?.length ? (
            <div role="listbox" aria-label={resultsLabel} className={s.results}>
              {search.rows.map(children)}
            </div>
          ) : (
            <p className={s.empty} role="status">
              No matches.
            </p>
          )}
        </Floating>
      )}
    </div>
  );
}

export function useCandidates(
  query: string | null,
  side: Direction,
  other?: Endpoint | null,
  scope?: { teamId: string; piId: string },
  excludeDependencyId?: string,
) {
  return useSearch<Candidate>(
    query !== null
      ? '/api/dependencies/candidates?' +
          new URLSearchParams({
            q: query,
            ...scope,
            ...(other && { workItemId: other.id, role: side }),
            ...(excludeDependencyId && { excludeDependencyId }),
          })
      : null,
  );
}

export function CandidateOption({
  candidate: c,
  trainId,
  pick,
  showTeam,
}: {
  candidate: Candidate;
  trainId?: string;
  pick: (item: Endpoint) => void;
  showTeam?: boolean;
}) {
  const reason = c.alreadyLinked
    ? 'Already linked'
    : c.wouldCreateCycle
      ? 'Would create a cycle'
      : trainId && c.trainId !== trainId
        ? 'In another ART'
        : null;
  return (
    <button
      type="button"
      role="option"
      aria-selected={false}
      disabled={Boolean(reason)}
      title={c.teamName}
      onClick={() => pick(c)}
    >
      <span className={s.mono}>{c.workItemKey}</span>
      <span className={s.resultText}>
        <span>{c.title}</span>
        {showTeam ? (
          <small>Work item · {c.teamName}</small>
        ) : (
          <FeatureChip item={c} />
        )}
      </span>
      <span>{reason ?? c.sprintName ?? 'Backlog'}</span>
    </button>
  );
}

// A search that turns into a card once a work item is picked, and back with ×.
export function WorkItemSide({
  side,
  item,
  locked,
  other,
  trainId,
  excludeDependencyId,
  scope,
  change,
}: {
  side: Direction;
  item: Endpoint | null;
  locked?: boolean;
  other?: Endpoint | null;
  // External needs belong to one ART, so their work items must too.
  trainId?: string;
  excludeDependencyId?: string;
  scope?: { teamId: string; piId: string };
  change: (item: Endpoint | null) => void;
}) {
  const [q, setQ] = useState<string | null>(null);
  const touched = useRef(false);
  // Only a pick or a clear moves focus, not a card that swaps sides later.
  useEffect(() => {
    touched.current = false;
  }, [item]);
  const search = useCandidates(
    item ? null : (q?.trim() ?? null),
    side,
    other,
    scope,
    excludeDependencyId,
  );
  const pick = (next: Endpoint | null) => {
    touched.current = true;
    setQ(null);
    change(next);
  };
  return (
    <Side side={side}>
      {item ? (
        <ItemCard
          item={item}
          clear={locked ? undefined : () => pick(null)}
          clearLabel={'Clear ' + side}
          // eslint-disable-next-line react-hooks/refs -- Only read when the card mounts, to keep focus in this field.
          focusClear={touched.current}
        />
      ) : (
        <>
          <SearchInput
            value={q ?? ''}
            label={'Search ' + side + ' by ID or title'}
            placeholder="Search by ID or title"
            // eslint-disable-next-line react-hooks/refs -- Only read when the input mounts, to keep focus in this field.
            autoFocus={touched.current}
            change={(text) => setQ(text || null)}
            browse={() => setQ('')}
            resultsLabel="Matching work items"
            search={search}
          >
            {(c) => (
              <CandidateOption
                key={c.id}
                candidate={c}
                trainId={trainId}
                pick={pick}
              />
            )}
          </SearchInput>
        </>
      )}
    </Side>
  );
}

export function NeedFields({
  value,
  change,
  children,
}: {
  value: NewNeed;
  change: (value: NewNeed) => void;
  children?: ReactNode;
}) {
  const field = (
    key: keyof NewNeed,
    label: ReactNode,
    maxLength: number,
    placeholder?: string,
  ) => (
    <label className={s.field}>
      <span>{label}</span>
      <input
        value={value[key]}
        maxLength={maxLength}
        placeholder={placeholder}
        required={key !== 'contact'}
        onChange={(e) => change({ ...value, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <div className={s.need}>
      {field('title', 'What’s needed', 160)}
      <div className={s.pair}>
        {field('provider', 'Provider', 120, 'Vendor, department or team')}
        {field(
          'contact',
          <>
            Contact <small>· optional</small>
          </>,
          200,
          'Name or email',
        )}
      </div>
      {children}
    </div>
  );
}

export function DateField({
  outside,
  value,
  disabled,
  change,
}: {
  outside: Direction;
  value: string;
  disabled?: boolean;
  change: (value: string) => void;
}) {
  return (
    <label className={s.field}>
      <span>
        {outside === 'predecessor' ? 'Expected by' : 'Expected on'}{' '}
        <small>· optional</small>
      </span>
      <input
        type="date"
        value={value}
        disabled={disabled}
        title={disabled ? 'Change this date in Edit dependency' : undefined}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}

export function SwapDivider({ tip, swap }: { tip?: string; swap: () => void }) {
  return (
    <div className={s.swap}>
      <button
        type="button"
        aria-label="Swap predecessor and successor"
        title={tip}
        onClick={swap}
      >
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M8 4V20M8 4L4 8M8 4L12 8M16 20V4M16 20L12 16M16 20L20 16" />
        </svg>
        Swap
      </button>
    </div>
  );
}

export function OrderClash() {
  return (
    <div className={s.clash} role="status">
      <KumikoIcon name="warning" size={16} />
      <span>
        <span>
          <b>The predecessor finishes after the successor starts.</b> The
          successor cannot start until the predecessor is complete.
        </span>
        <span>
          To correct this, move the successor to a later Sprint or move the
          predecessor to an earlier Sprint.
        </span>
      </span>
    </div>
  );
}
