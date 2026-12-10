'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { getTimeZoneOption } from '@/domain/calendar/iso-week';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './preferences.module.css';

type TimeZoneOption = ReturnType<typeof getTimeZoneOption>;

function searchable(text: string) {
  return text
    .toLowerCase()
    .replaceAll('−', '-')
    .replace(/([+-])0(?=\d)/g, '$1');
}

export function TimeZonePicker({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly TimeZoneOption[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  const [open, setOpen] = useState(!value);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const terms = searchable(query)
    .split(/[\s·/_]+/)
    .filter(Boolean);
  const matches = terms.length
    ? options.filter(({ label, value }) => {
        const text = searchable(`${label} ${value}`);
        return terms.every((term) => text.includes(term));
      })
    : options;
  const selectedLabel =
    options.find((option) => option.value === value)?.label ??
    'Select a time zone';
  const active = matches[activeIndex];

  useEffect(() => {
    if (open) search.current?.focus();
  }, [open]);

  useEffect(() => {
    activeOption.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  function close(restoreFocus: boolean) {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
    if (restoreFocus) trigger.current?.focus();
  }

  function choose(option: TimeZoneOption) {
    if (disabled) return;
    close(true);
    if (option.value !== value) onChange(option.value);
  }

  return (
    <div
      className={`${styles.zonePicker} ${styles.wide}`}
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget))
          close(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.zoneTrigger}
        aria-label={`${label}: ${selectedLabel}`}
        aria-expanded={open}
        aria-disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (open) close(false);
          else setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open && !disabled) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span>{selectedLabel}</span>
        <KumikoIcon name="chevron" size={13} />
      </button>
      {open && (
        <div className={styles.zoneDropdown}>
          <input
            ref={search}
            type="text"
            role="combobox"
            className={styles.zoneSearch}
            aria-label="Search time zones"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={
              active ? `${listId}-${activeIndex}` : undefined
            }
            placeholder="Search time zones"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
              activeOption.current?.closest('ul')?.scrollTo(0, 0);
            }}
            onKeyDown={(event) => {
              switch (event.key) {
                case 'Escape':
                  event.preventDefault();
                  event.stopPropagation();
                  close(true);
                  break;
                case 'ArrowDown':
                case 'ArrowUp':
                  event.preventDefault();
                  if (matches.length)
                    setActiveIndex((index) =>
                      event.key === 'ArrowDown'
                        ? (index + 1) % matches.length
                        : (index + matches.length - 1) % matches.length,
                    );
                  break;
                case 'Enter':
                  event.preventDefault();
                  if (active) choose(active);
                  break;
              }
            }}
          />
          <ul id={listId} role="listbox" aria-label={label}>
            {matches.map((option, index) => (
              <li
                key={option.value}
                id={`${listId}-${index}`}
                ref={index === activeIndex ? activeOption : undefined}
                role="option"
                aria-selected={option.value === value}
                data-active={index === activeIndex || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {option.label}
              </li>
            ))}
          </ul>
          {matches.length === 0 && <p role="status">No matching time zones.</p>}
        </div>
      )}
    </div>
  );
}
