'use client';

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { KumikoIcon } from '../icons/KumikoIcon';
import { RegistryMenu } from './RegistryMenu';
import styles from './registry.module.css';
import detail from '../work-items/work-items.module.css';

export type PickerOption = {
  id: string;
  name: string;
  recordStatus?: string;
  color?: string;
  icon?: ReactNode;
  dot?: boolean;
  initials?: string;
  sublabel?: string;
  group?: string;
  disabled?: boolean;
};

function OptionLabel({
  option,
  expanded,
}: {
  option: PickerOption;
  expanded?: boolean;
}) {
  return (
    <>
      {option.icon}
      {option.color && (
        <i
          className={
            option.initials
              ? detail.avatar
              : option.dot
                ? detail.dot
                : styles.pickerSwatch
          }
          style={{ backgroundColor: option.color }}
          aria-hidden="true"
          data-initials={option.initials}
        />
      )}
      {option.name}
      {option.recordStatus === 'archived' && ' (Archived)'}
      {expanded && option.sublabel && (
        <small className={detail.optionNote}>{option.sublabel}</small>
      )}
    </>
  );
}

export function WorkItemSelect({
  label,
  options,
  value,
  disabled,
  onChange,
  variant,
  visualLabel,
}: {
  label: string;
  options: readonly PickerOption[];
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
  variant?: 'header' | 'field';
  visualLabel?: ReactNode;
}) {
  const selected = options.find((option) => option.id === value);
  const groups = new Map<string | undefined, PickerOption[]>();
  if (variant) {
    for (const option of options) {
      const group = groups.get(option.group) ?? [];
      group.push(option);
      groups.set(option.group, group);
    }
  }
  return (
    <WorkPicker
      label={label}
      text={selected ? <OptionLabel option={selected} /> : '—'}
      accessibleValue={
        selected
          ? selected.name +
            (selected.recordStatus === 'archived' ? ' (Archived)' : '')
          : 'None'
      }
      disabled={disabled}
      variant={variant}
      visualLabel={visualLabel}
      listbox
    >
      {(close) => {
        const row = (option: PickerOption) => (
          <button
            key={option.id}
            type="button"
            disabled={disabled || option.disabled}
            role={variant ? 'option' : undefined}
            aria-selected={variant ? option.id === value : undefined}
            aria-pressed={variant ? undefined : option.id === value}
            onClick={() => {
              close();
              onChange(option.id);
            }}
          >
            <span className={styles.pickerOption}>
              <OptionLabel option={option} expanded={Boolean(variant)} />
            </span>
            {option.id === value && <KumikoIcon name="check" size={14} />}
          </button>
        );
        return variant
          ? [...groups].map(([name, rows]) =>
              name ? (
                <div
                  key={name}
                  role="group"
                  aria-label={name}
                  className={detail.optionGroup}
                >
                  <div aria-hidden="true">{name}</div>
                  {rows.map(row)}
                </div>
              ) : (
                rows.map(row)
              ),
            )
          : options.map(row);
      }}
    </WorkPicker>
  );
}

function WorkPicker({
  label,
  text,
  accessibleValue,
  disabled,
  className,
  children,
  variant,
  visualLabel,
  listbox = false,
}: {
  label: string;
  text: ReactNode;
  accessibleValue: string;
  disabled: boolean;
  className?: string;
  children: (close: () => void) => ReactNode;
  variant?: 'header' | 'field';
  visualLabel?: ReactNode;
  listbox?: boolean;
}) {
  if (variant)
    return (
      <FloatingPicker
        label={label}
        accessibleValue={accessibleValue}
        visualLabel={visualLabel}
        text={text}
        variant={variant}
        disabled={disabled}
        listbox={listbox}
        className={className}
      >
        {children}
      </FloatingPicker>
    );
  return (
    <div>
      <span>{label}</span>
      <RegistryMenu
        label={`${label}: ${accessibleValue}`}
        disabled={disabled}
        className={`${styles.metaPicker} ${className ?? ''}`}
        trigger={
          <>
            {text}
            <KumikoIcon name="chevron" size={13} />
          </>
        }
      >
        {children}
      </RegistryMenu>
    </div>
  );
}

function FloatingPicker({
  label,
  accessibleValue,
  visualLabel,
  text,
  variant,
  disabled,
  listbox,
  className,
  children,
}: {
  label: string;
  accessibleValue: string;
  visualLabel?: ReactNode;
  text: ReactNode;
  variant: 'header' | 'field';
  disabled: boolean;
  listbox: boolean;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);

  function open() {
    document.dispatchEvent(new Event('azusa:work-item-picker-open'));
    setHost(trigger.current?.closest('dialog') ?? document.body);
  }
  function dismiss() {
    setHost(null);
    document.getElementById(id + '-trigger')?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const button = trigger.current;
    const popup = panel.current;
    if (!host || !button || !popup) return;
    function position() {
      if (!button || !popup) return;
      const anchor = button.getBoundingClientRect();
      const bounds =
        host instanceof HTMLDialogElement ? host.getBoundingClientRect() : null;
      const left = Math.max(8, (bounds?.left ?? 0) + 8);
      const right = Math.min(innerWidth, bounds?.right ?? innerWidth) - 8;
      const top = Math.max(8, (bounds?.top ?? 0) + 8);
      const bottom = Math.min(innerHeight, bounds?.bottom ?? innerHeight) - 8;
      const below = bottom - anchor.bottom - 6;
      const above = anchor.top - top - 6;
      const useAbove =
        below < Math.min(popup.scrollHeight, 240) && above > below;
      popup.style.maxWidth = `${right - left}px`;
      popup.style.maxHeight = `${Math.max(36, useAbove ? above : below)}px`;
      popup.style.left = `${Math.max(left, Math.min(anchor.left, right - popup.offsetWidth))}px`;
      popup.style.top = `${Math.max(top, useAbove ? anchor.top - 6 - popup.offsetHeight : anchor.bottom + 6)}px`;
    }
    function close() {
      setHost(null);
    }
    function outside(event: Event) {
      const node = event.target as Node;
      if (!button?.contains(node) && !popup?.contains(node)) close();
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(popup);
    (
      popup.querySelector<HTMLElement>(
        '[aria-selected="true"]:not(:disabled), [aria-pressed="true"][tabindex="0"]',
      ) ?? popup.querySelector<HTMLElement>('button:not(:disabled)')
    )?.focus();
    document.addEventListener('azusa:work-item-picker-open', close);
    document.addEventListener('azusa:glossary-open', close);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      document.removeEventListener('azusa:work-item-picker-open', close);
      document.removeEventListener('azusa:glossary-open', close);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
    };
  }, [host]);
  return (
    <div className={detail.picker} data-variant={variant}>
      <span>{visualLabel ?? label}</span>
      <button
        type="button"
        ref={trigger}
        id={id + '-trigger'}
        aria-label={`${label}: ${accessibleValue}`}
        aria-haspopup={listbox ? 'listbox' : 'dialog'}
        aria-expanded={Boolean(host)}
        aria-controls={host ? id : undefined}
        disabled={disabled}
        onClick={() => (host ? dismiss() : open())}
        onKeyDown={(event) => {
          if (!host && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            open();
          }
        }}
      >
        {text}
        <KumikoIcon name="chevron" size={13} />
      </button>
      {host &&
        createPortal(
          <div
            id={id}
            ref={panel}
            role={listbox ? 'listbox' : 'dialog'}
            aria-label={label}
            className={`${styles.menu} ${detail.pickerPopup} ${className ?? ''}`}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                dismiss();
                return;
              }
              if (
                !listbox ||
                !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)
              )
                return;
              const rows = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  '[role="option"]:not(:disabled)',
                ),
              );
              const index = rows.indexOf(
                document.activeElement as HTMLButtonElement,
              );
              const next =
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? rows.length - 1
                    : (index +
                        (event.key === 'ArrowUp' ? -1 : 1) +
                        rows.length) %
                      rows.length;
              event.preventDefault();
              rows[next]?.focus();
            }}
          >
            <div className={styles.menuContent}>{children(dismiss)}</div>
          </div>,
          host,
        )}
    </div>
  );
}

const dayFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const daySteps: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

export function WorkItemDatePicker({
  value,
  disabled,
  onChange,
  variant,
}: {
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
  variant?: 'field';
}) {
  const [month, setMonth] = useState(() => {
    if (value) return new Date(`${value.slice(0, 7)}-01T00:00:00Z`);
    const today = new Date();
    return new Date(Date.UTC(today.getFullYear(), today.getMonth(), 1));
  });
  const [focusDay, setFocusDay] = useState(value ? Number(value.slice(-2)) : 1);
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  const last = new Date(month);
  last.setUTCMonth(index + 1, 0);
  const days = last.getUTCDate();
  const caption = value
    ? dayFormat.format(new Date(`${value}T00:00:00Z`))
    : '—';
  function moveMonth(by: number) {
    const next = new Date(month);
    next.setUTCMonth(index + by);
    setMonth(next);
    setFocusDay(1);
  }
  return (
    <WorkPicker
      label="Target date"
      text={caption}
      accessibleValue={value ? caption : 'No target date'}
      disabled={disabled}
      className={styles.datePicker}
      variant={variant}
    >
      {(close) => (
        <>
          <div className={styles.datePickerHeader}>
            <button
              type="button"
              aria-label="Previous month"
              disabled={year === 1 && index === 0}
              onClick={() => moveMonth(-1)}
            >
              <KumikoIcon name="chevron" size={13} />
            </button>
            <strong aria-live="polite">{monthFormat.format(month)}</strong>
            <button
              type="button"
              aria-label="Next month"
              disabled={year === 9999 && index === 11}
              onClick={() => moveMonth(1)}
            >
              <KumikoIcon name="chevron" size={13} />
            </button>
          </div>
          <div
            className={styles.datePickerDays}
            role="group"
            aria-label="Days of the month"
          >
            {weekdays.map((day) => (
              <span key={day} aria-hidden="true">
                {day}
              </span>
            ))}
            {Array.from({ length: days }, (_, i) => {
              const day = i + 1;
              const date = new Date(month);
              date.setUTCDate(day);
              const iso = date.toISOString().slice(0, 10);
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabled}
                  aria-label={dayFormat.format(date)}
                  style={
                    i === 0
                      ? { gridColumnStart: month.getUTCDay() + 1 }
                      : undefined
                  }
                  aria-pressed={iso === value}
                  tabIndex={day === focusDay ? 0 : -1}
                  onFocus={() => setFocusDay(day)}
                  onClick={() => {
                    close();
                    onChange(iso);
                  }}
                  onKeyDown={(event) => {
                    const step = daySteps[event.key];
                    if (step === undefined) return;
                    event.preventDefault();
                    const next = Math.max(1, Math.min(days, day + step));
                    event.currentTarget.parentElement
                      ?.querySelectorAll('button')
                      [next - 1]?.focus();
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
          {value && (
            <button
              type="button"
              className={styles.linkButton}
              disabled={disabled}
              onClick={() => {
                close();
                onChange(null);
              }}
            >
              Clear target date
            </button>
          )}
        </>
      )}
    </WorkPicker>
  );
}
