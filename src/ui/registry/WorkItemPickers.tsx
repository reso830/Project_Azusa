'use client';

import { useState, type ReactNode } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import { RegistryMenu } from './RegistryMenu';
import styles from './registry.module.css';

type PickerOption = {
  id: string;
  name: string;
  recordStatus?: string;
  color?: string;
};

function OptionLabel({ option }: { option: PickerOption }) {
  return (
    <>
      {option.color && (
        <i
          className={styles.pickerSwatch}
          style={{ backgroundColor: option.color }}
          aria-hidden="true"
        />
      )}
      {option.name}
      {option.recordStatus === 'archived' && ' (Archived)'}
    </>
  );
}

export function WorkItemSelect({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly PickerOption[];
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const selected = options.find((option) => option.id === value);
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
    >
      {(close) =>
        options.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={disabled}
            aria-pressed={option.id === value}
            onClick={() => {
              close();
              onChange(option.id);
            }}
          >
            <span className={styles.pickerOption}>
              <OptionLabel option={option} />
            </span>
            {option.id === value && <KumikoIcon name="check" size={14} />}
          </button>
        ))
      }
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
}: {
  label: string;
  text: ReactNode;
  accessibleValue: string;
  disabled: boolean;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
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
}: {
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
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
