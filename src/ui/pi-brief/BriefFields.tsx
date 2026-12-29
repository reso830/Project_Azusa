'use client';

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { PiBriefView } from '@/domain/pi-brief';
import d from '../dependencies/dependencies.module.css';
import { BlockedButton } from '../hint/Hint';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { KumikoIconName } from '../icons/kumiko-icons';
import { ApiRequestError } from '../organization/controls';
import w from '../work-items/work-items.module.css';
import s from './pi-brief.module.css';

export type CardProps = {
  view: PiBriefView;
  /** Reads the brief again. Rejects when the read fails. */
  reload: () => Promise<PiBriefView>;
  saved: (message: string, key?: string) => void;
};

export function shortDate(date: string, year = false) {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    // A date without a time is UTC midnight, so format it in UTC.
    ...(date.length === 10 && { timeZone: 'UTC' }),
    ...(year && { year: 'numeric' }),
  });
}

/** After a refused save, shows the record as it is now instead of overwriting it. */
export async function explainConflict<T extends { mutationVersion: number }>(
  cause: unknown,
  base: T,
  read: () => Promise<T | undefined>,
  reset: (latest: T) => void,
  linksChanged?: (latest: T) => boolean,
) {
  if (!(cause instanceof ApiRequestError && [404, 409].includes(cause.status)))
    return cause;
  const latest = await read();
  if (!latest) return new Error('This record was deleted. Close this dialog.');
  if (
    latest.mutationVersion === base.mutationVersion &&
    !linksChanged?.(latest)
  )
    return cause;
  reset(latest);
  return new Error(
    'This record changed since you opened it. The latest version is shown now. Make your change again.',
  );
}

export function Actions({
  busy,
  error,
  close,
  label,
  blocked,
  danger,
  remove,
}: {
  busy: boolean;
  error?: string;
  close: () => void;
  label: string;
  blocked?: string | null;
  danger?: boolean;
  remove?: { label: string; onClick: () => void };
}) {
  return (
    <>
      {error && (
        <p role="alert" className={w.error}>
          {error}
        </p>
      )}
      <footer className={w.dialogFooter}>
        {remove && (
          <button type="button" className={d.delete} onClick={remove.onClick}>
            {remove.label}
          </button>
        )}
        <button type="button" className={w.quiet} onClick={close}>
          Cancel
        </button>
        <BlockedButton
          type="submit"
          className={danger ? w.danger : w.primary}
          blocked={blocked}
        >
          {busy ? 'Saving…' : label}
        </BlockedButton>
      </footer>
    </>
  );
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  change,
  clearable,
  className = d.segmented,
}: {
  label: string;
  options: readonly {
    value: T;
    label: string;
    name?: string;
    style?: object;
  }[];
  value: T | null;
  change: (value: T | null) => void;
  /** Picking the current option again clears it. */
  clearable?: boolean;
  className?: string;
}) {
  const current = Math.max(
    options.findIndex((o) => o.value === value),
    0,
  );
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={className}
      onKeyDown={(event) => {
        const step = {
          ArrowRight: 1,
          ArrowDown: 1,
          ArrowLeft: -1,
          ArrowUp: -1,
        }[event.key];
        if (!step) return;
        event.preventDefault();
        const radios = event.currentTarget.querySelectorAll('button');
        const from = [...radios].indexOf(event.target as HTMLButtonElement);
        const next = (from + step + options.length) % options.length;
        change(options[next]!.value);
        radios[next]!.focus();
      }}
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-label={option.name}
          aria-checked={option.value === value}
          tabIndex={index === current ? 0 : -1}
          style={option.style}
          onClick={() =>
            change(clearable && option.value === value ? null : option.value)
          }
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Places a panel under its anchor without being cut off by the dialog. */
export function Floating({
  children,
  ...props
}: { children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = panel.current!;
    const anchor = element.parentElement!;
    function place() {
      const rect = anchor.getBoundingClientRect();
      const height = element.offsetHeight;
      const below = rect.bottom + 4;
      const fits = below + height <= window.innerHeight - 8;
      element.style.left = rect.left + 'px';
      element.style.width = rect.width + 'px';
      element.style.top =
        (fits ? below : Math.max(8, rect.top - height - 4)) + 'px';
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
    };
  }, []);
  return (
    <div {...props} ref={panel} className={s.floating}>
      {children}
    </div>
  );
}

export type Option = {
  id: string;
  search: string;
  selected: boolean;
  content: ReactNode;
};

export function Combobox({
  multiple,
  labelledBy,
  listLabel,
  value = '',
  placeholder,
  icon = 'search',
  options,
  matches = (option, query) => option.search.toLowerCase().includes(query),
  empty,
  pick,
}: {
  labelledBy: string;
  listLabel: string;
  multiple?: boolean;
  value?: string;
  placeholder: string;
  icon?: KumikoIconName;
  options: readonly Option[];
  matches?: (option: Option, query: string) => boolean;
  empty: (query: string) => string;
  pick: (id: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState<string>();
  const [active, setActive] = useState(0);
  const open = query !== undefined;
  const text = (query ?? '').trim().toLowerCase();
  const hits = options.filter((option) => !text || matches(option, text));
  const highlighted = Math.min(active, hits.length - 1);
  const show = () => {
    if (open) return;
    setQuery('');
    setActive(0);
  };
  const hide = () => setQuery(undefined);
  function choose(option: Option | undefined) {
    if (!option) return;
    pick(option.id);
    hide();
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      // Close the list and leave the dialog open.
      event.preventDefault();
      event.stopPropagation();
      hide();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = (highlighted + step + hits.length) % (hits.length || 1);
      setActive(next);
      document.getElementById(id + next)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open) choose(hits[highlighted]);
    }
  }
  return (
    <div className={s.combobox}>
      <KumikoIcon name={icon} size={15} />
      <input
        type="text"
        role="combobox"
        aria-labelledby={labelledBy}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open && hits.length ? id : undefined}
        aria-activedescendant={
          open && hits.length ? id + highlighted : undefined
        }
        autoComplete="off"
        value={query ?? value}
        placeholder={placeholder}
        onClick={show}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        onBlur={hide}
      />
      {value && <KumikoIcon name="search" size={15} />}
      {open && (
        // Keeps focus in the field, so picking does not close the list first.
        <Floating onMouseDown={(event) => event.preventDefault()}>
          {hits.length ? (
            <div
              role="listbox"
              id={id}
              aria-label={listLabel}
              aria-multiselectable={multiple}
            >
              {hits.map((option, index) => (
                <div
                  key={option.id}
                  id={id + index}
                  role="option"
                  aria-selected={option.selected}
                  data-active={index === highlighted || undefined}
                  className={s.option}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(option)}
                >
                  {option.content}
                  <span className={s.tick}>
                    {option.selected && <KumikoIcon name="check" size={14} />}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p role="status" className={s.noHits}>
              {empty((query ?? '').trim())}
            </p>
          )}
        </Floating>
      )}
    </div>
  );
}
