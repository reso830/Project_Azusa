'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import type { HighLevelEstimateUnit } from '@/domain/registry/schemas';
import type { EstimateRevisionView } from '@/domain/registry/read-models';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './registry.module.css';

export function useRegistryAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run<T>(operation: () => Promise<T>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(undefined);
    try {
      return await operation();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'The change could not be saved.',
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function field(data: FormData, key: string) {
  return String(data.get(key) ?? '');
}

export function estimateInput(data: FormData) {
  return {
    value: Number(field(data, 'estimateValue')),
    unit: field(data, 'estimateUnit') as HighLevelEstimateUnit,
    note: field(data, 'estimateNote'),
  };
}

export function EstimateFields({
  revision,
  errorId,
}: {
  revision?: EstimateRevisionView;
  errorId?: string;
}) {
  return (
    <div className={styles.estimateFields}>
      <label>
        High-Level Estimate
        <input
          aria-label="Estimate value"
          aria-describedby={errorId}
          aria-invalid={errorId ? true : undefined}
          name="estimateValue"
          type="number"
          defaultValue={revision?.estimateValue}
          min="0.01"
          max="99999999.99"
          step="0.01"
          required
        />
      </label>
      <div
        className={styles.segments}
        role="radiogroup"
        aria-label="Estimate unit"
      >
        {(
          [
            ['days', 'Days'],
            ['weeks', 'Weeks'],
            ['sp', 'SP'],
          ] as const
        ).map(([value, label]) => (
          <label key={value}>
            <input
              className={styles.visuallyHidden}
              type="radio"
              name="estimateUnit"
              value={value}
              defaultChecked={value === (revision?.estimateUnit ?? 'days')}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <label className={styles.fullField}>
        Note · optional
        <textarea
          name="estimateNote"
          rows={2}
          maxLength={500}
          defaultValue={revision?.note ?? ''}
          placeholder="e.g. Fraud checks added after review"
        />
      </label>
    </div>
  );
}

type Swatch<T> = {
  value: T;
  label: string;
  bg: string;
  border: string;
  swatch: string;
};

export function RegistryPalette<T extends string>({
  label,
  caption = label,
  colours,
  value,
  onChange,
}: {
  label: string;
  caption?: string;
  colours: readonly Swatch<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const selected = colours.findIndex((colour) => colour.value === value);
  const group = useRef<HTMLDivElement>(null);
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let destination: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        destination = (index + 1) % colours.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        destination = (index + colours.length - 1) % colours.length;
        break;
      case 'Home':
        destination = 0;
        break;
      case 'End':
        destination = colours.length - 1;
        break;
      default:
        return;
    }
    const colour = colours[destination];
    if (!colour) return;
    event.preventDefault();
    onChange(colour.value);
    group.current?.querySelectorAll('button')[destination]?.focus();
  }
  return (
    <div>
      <span className={styles.fieldLabel}>{caption}</span>
      <div
        ref={group}
        className={styles.swatches}
        role="radiogroup"
        aria-label={label}
      >
        {colours.map((colour, index) => (
          <button
            key={colour.value}
            type="button"
            role="radio"
            title={colour.label}
            aria-label={colour.label}
            aria-checked={index === selected}
            tabIndex={index === Math.max(selected, 0) ? 0 : -1}
            style={{ backgroundColor: colour.bg, borderColor: colour.border }}
            onClick={() => onChange(colour.value)}
            onKeyDown={(event) => move(event, index)}
          >
            <span
              className={styles.swatchDot}
              style={{ backgroundColor: colour.swatch }}
              aria-hidden="true"
            />
            {index === selected && (
              <span className={styles.swatchCheck}>
                <KumikoIcon name="check" size={13} />
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
