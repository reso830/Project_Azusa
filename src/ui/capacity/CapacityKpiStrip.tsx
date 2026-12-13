import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { useEffect, useRef } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { TeamPiCapacityView } from '../../domain/capacity/types';
import type { CapacityMutation } from './CapacityPlannerWorkspace';
import {
  BreakdownPopover,
  ForecastBreakdown,
  capacityNumber,
  velocityLabel,
} from './BreakdownPopover';
import styles from './capacity.module.css';

export function CapacityKpiStrip({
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
  const { kpi, velocity, team, pi } = view;
  const pair = { teamId: team.id, piId: pi.id };
  const source = velocityLabel(velocity);
  const developmentDays = capacityNumber(kpi.piDevDaysDisplay);
  const velocityField = useRef<HTMLInputElement>(null);
  const velocityEdit = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (editingVelocity) velocityField.current?.focus();
  }, [editingVelocity]);
  function finishEditing() {
    onEditorChange(false);
    velocityEdit.current?.focus();
  }
  const excludedTitle = `Excluded members (${view.excludedMembers.length})`;
  const fteValue = kpi.eligibleFte.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
  const fte = (
    <>
      {fteValue} <small>FTE</small>
    </>
  );
  return (
    <section className={styles.kpis} aria-label="Capacity summary">
      <article className={styles.planned}>
        <h2>
          <GlossaryTerm termId="planned-sp" surface="dark">
            Planned SP
          </GlossaryTerm>
        </h2>
        <div className={styles.kpiValue}>
          — <small>Not yet available</small>
        </div>
      </article>
      <article>
        <h2>
          <GlossaryTerm termId="development-capacity">
            Development capacity
          </GlossaryTerm>
        </h2>
        <div className={styles.kpiValue}>
          {developmentDays} <small>days</small>
        </div>
      </article>
      <article
        className={
          velocity.piOverrideValue !== null
            ? styles.velocityOverridden
            : undefined
        }
        aria-label="Normalized velocity"
      >
        <div className={styles.velocityHeading}>
          <h2>
            <GlossaryTerm termId="normalized-velocity">
              Normalized velocity
            </GlossaryTerm>
          </h2>
          {!view.readOnly && (
            <div className={styles.velocityActions}>
              {velocity.piOverrideValue !== null && !editingVelocity && (
                <button
                  type="button"
                  aria-label="Reset PI velocity override"
                  title="Reset PI velocity override"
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
                </button>
              )}
              <button
                ref={velocityEdit}
                type="button"
                aria-label="Edit PI velocity override"
                title="Edit PI velocity override"
                aria-expanded={editingVelocity}
                aria-disabled={busy || undefined}
                onClick={() => {
                  if (!busy) onEditorChange(true);
                }}
              >
                <KumikoIcon name="edit" size={16} />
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
                title="Save PI override"
                aria-disabled={busy || undefined}
              >
                <KumikoIcon name="check" size={16} />
              </button>
              <button
                type="button"
                aria-label="Cancel velocity edit"
                title="Cancel"
                disabled={busy}
                onClick={finishEditing}
              >
                <KumikoIcon name="close" size={16} />
              </button>
            </div>
            {mutationError && (
              <p className={styles.warning} role="alert">
                {mutationError}
              </p>
            )}
          </form>
        ) : (
          <div className={styles.kpiValue} title={'Velocity source: ' + source}>
            {capacityNumber(velocity.value)} <small>SP / day</small>
          </div>
        )}
      </article>
      <article>
        <h2>
          <GlossaryTerm termId="forecast-sp">Forecast SP</GlossaryTerm>
        </h2>
        <div className={styles.kpiValue}>
          <ForecastBreakdown view={view} label="PI" kpi />
        </div>
      </article>
      <article>
        <h2>Team FTE</h2>
        <div className={styles.kpiValue}>
          {view.excludedMembers.length ? (
            <BreakdownPopover
              label={`${fteValue} FTE · ${excludedTitle}`}
              title={excludedTitle}
              trigger={fte}
            >
              <ul className={styles.excluded}>
                {view.excludedMembers.map((member) => (
                  <li key={member.memberId}>
                    {member.fullName} ·{' '}
                    {member.exclusionReason === 'archived'
                      ? 'Archived'
                      : member.role}{' '}
                    · {member.locationCode}
                    {member.excludedIterationIds.length > 0 &&
                      member.excludedIterationIds.length <
                        view.iterations.length && (
                        <small>
                          {view.iterations
                            .filter((sprint) =>
                              member.excludedIterationIds.includes(
                                sprint.iterationId,
                              ),
                            )
                            .map((sprint) => sprint.name)
                            .join(', ')}
                        </small>
                      )}
                  </li>
                ))}
              </ul>
            </BreakdownPopover>
          ) : (
            fte
          )}
        </div>
      </article>
    </section>
  );
}
