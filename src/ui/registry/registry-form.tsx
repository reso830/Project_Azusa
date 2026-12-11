'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import type { HighLevelEstimateUnit } from '@/domain/registry/schemas';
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

export function EstimateFields() {
  return (
    <div className={styles.estimateFields}>
      <label>
        Estimate value
        <input
          name="estimateValue"
          type="number"
          min="0.01"
          max="99999999.99"
          step="0.01"
          required
        />
      </label>
      <label>
        Estimate unit
        <select
          name="estimateUnit"
          aria-label="Estimate unit"
          defaultValue="days"
        >
          <option value="days">Days</option>
          <option value="weeks">Weeks</option>
          <option value="sp">SP</option>
        </select>
      </label>
      <label className={styles.fullField}>
        Revision note (optional)
        <textarea name="estimateNote" rows={2} maxLength={500} />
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
  colours,
  value,
  onChange,
}: {
  label: string;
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
      <span className={styles.fieldLabel}>{label}</span>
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
