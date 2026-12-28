import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { useEffect, useRef } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { TeamPiCapacityView } from '../../domain/capacity/types';
import type { CapacityMutation } from './CapacityPlannerWorkspace';
import { velocityLabel } from '../../domain/capacity/velocity';
import { capacityNumber } from './BreakdownPopover';
import styles from './capacity.module.css';

import { calculateLoad } from '@/domain/capacity/load';
export function LoadPill({
  planned,
  forecast,
}: {
  planned: number | null;
  forecast: number | null;
}) {
  if (planned === null || forecast === null) return null;
  const { band, loadPct } = calculateLoad(planned, forecast);
  return (
    <span className={styles.load} data-band={band}>
      {loadPct === null ? '—' : Math.round(loadPct) + '%'}
    </span>
  );
}
export function PiVelocityField({
  view,
  busy,
  mutate,
  mutationError,
  editingVelocity,
  onEditorChange,
}: {
  view: TeamPiCapacityView;
  busy: boolean;
  mutate: CapacityMutation;
  mutationError?: string;
  editingVelocity: boolean;
  onEditorChange: (open: boolean) => void;
}) {
  const { velocity, team, pi } = view;
  const pair = { teamId: team.id, piId: pi.id };
  const source = velocityLabel(velocity);
  const restoreFocus = useRef(false);
  const velocityField = useRef<HTMLInputElement>(null);
  const velocityEdit = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (editingVelocity) velocityField.current?.focus();
    else if (restoreFocus.current) {
      velocityEdit.current?.focus();
      restoreFocus.current = false;
    }
  }, [editingVelocity]);
  function finishEditing() {
    restoreFocus.current = true;
    onEditorChange(false);
  }
  const reset = view.velocityAfterReset;
  const fallback = reset
    ? velocityLabel(reset) +
      (reset.value === null ? '' : ' (' + capacityNumber(reset.value) + ')')
    : '';
  return (
    <div className={styles.velocityField}>
      <GlossaryTerm termId="normalized-velocity">PI velocity</GlossaryTerm>
      <article
        className={
          velocity.piOverrideValue !== null
            ? styles.velocityOverridden
            : undefined
        }
        aria-label="Normalized velocity"
      >
        <div className={styles.velocityHeading}>
          {!view.readOnly && !editingVelocity && (
            <div className={styles.velocityActions}>
              {velocity.piOverrideValue !== null && !editingVelocity && (
                <button
                  type="button"
                  aria-label="Reset PI velocity override"
                  aria-describedby="velocity-reset"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await mutate(
                        'velocity-override?' + new URLSearchParams(pair),
                        'DELETE',
                      )
                    )
                      velocityEdit.current?.focus();
                  }}
                >
                  <KumikoIcon name="refresh" size={16} />
                  <span
                    role="tooltip"
                    id="velocity-reset"
                    className={styles.velocityHint}
                  >
                    Reset to {fallback}
                  </span>
                </button>
              )}
              <button
                ref={velocityEdit}
                type="button"
                aria-label="Edit PI velocity override"
                aria-describedby="velocity-edit"
                aria-expanded={editingVelocity}
                aria-disabled={busy || undefined}
                onClick={() => {
                  if (!busy) onEditorChange(true);
                }}
              >
                <KumikoIcon name="edit" size={16} />
                <span
                  role="tooltip"
                  id="velocity-edit"
                  className={styles.velocityHint}
                >
                  Override for this PI
                </span>
              </button>
            </div>
          )}
        </div>
        {editingVelocity && !view.readOnly ? (
          <form
            className={styles.velocityEditor}
            aria-label="Normalized velocity"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !busy) finishEditing();
            }}
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              const value = Number(
                new FormData(event.currentTarget).get('override'),
              );
              if (
                await mutate('velocity-override', 'PUT', {
                  ...pair,
                  velocity: value,
                })
              )
                finishEditing();
            }}
          >
            <input
              ref={velocityField}
              aria-label="PI velocity override"
              type="number"
              name="override"
              min="0"
              max="1000"
              step="any"
              defaultValue={velocity.piOverrideValue ?? velocity.value ?? ''}
              readOnly={busy}
              required
            />
            <small>SP / day</small>
            <div className={styles.velocityActions}>
              <button
                type="submit"
                aria-label="Save PI override"
                aria-describedby="velocity-save"
                aria-disabled={busy || undefined}
              >
                <KumikoIcon name="check" size={16} />
                <span
                  role="tooltip"
                  id="velocity-save"
                  className={styles.velocityHint}
                >
                  Save PI override
                </span>
              </button>
              <button
                type="button"
                aria-label="Cancel velocity edit"
                aria-describedby="velocity-cancel"
                disabled={busy}
                onClick={finishEditing}
              >
                <KumikoIcon name="close" size={16} />
                <span
                  role="tooltip"
                  id="velocity-cancel"
                  className={styles.velocityHint}
                >
                  Cancel
                </span>
              </button>
            </div>
            {mutationError && (
              <p className={styles.warning} role="alert">
                {mutationError}
              </p>
            )}
          </form>
        ) : (
          <div
            className={styles.kpiValue}
            tabIndex={0}
            aria-describedby="velocity-source"
          >
            {capacityNumber(velocity.value)} <small>SP / day</small>
            <span
              role="tooltip"
              id="velocity-source"
              className={styles.velocityHint}
            >
              Velocity source: {source}
              {reset ? ' · ' + fallback : ''}
            </span>
          </div>
        )}
      </article>
    </div>
  );
}
