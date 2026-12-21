import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { useEffect, useRef } from 'react';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { TeamPiCapacityView } from '../../domain/capacity/types';
import type { CapacityMutation } from './CapacityPlannerWorkspace';
import {
  BreakdownPopover,
  capacityNumber,
  velocityLabel,
} from './BreakdownPopover';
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
function Term({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <>
      <GlossaryTerm termId={name.toLowerCase().replaceAll(' ', '-')}>
        <span className={styles.hiddenLabel}>{name}</span>
        <span aria-hidden>{children}</span>
      </GlossaryTerm>
      <span className={styles.hiddenLabel}>{children}</span>
    </>
  );
}
export function CapacitySummaryHeader({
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
    <section className={styles.summary} aria-label="Capacity summary">
      <article>
        <Term name="Planned SP">{kpi.plannedSp ?? '—'}</Term> of{' '}
        <Term name="Forecast SP">
          {capacityNumber(kpi.piForecastSpDisplay)} SP
        </Term>{' '}
        planned{' '}
        <LoadPill planned={kpi.plannedSp} forecast={kpi.piForecastSpDisplay} />
      </article>
      <span aria-hidden="true">·</span>
      <article>
        <Term name="Development capacity">{developmentDays} dev days</Term>
      </article>
      <span aria-hidden="true">·</span>
      <article
        className={
          velocity.piOverrideValue !== null
            ? styles.velocityOverridden
            : undefined
        }
        aria-label="Normalized velocity"
      >
        <div className={styles.velocityHeading}>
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
            <Term name="Normalized velocity">
              {capacityNumber(velocity.value)} SP / day
            </Term>
          </div>
        )}
      </article>
      <span aria-hidden="true">·</span>
      <article>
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
