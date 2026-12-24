'use client';

import { getFeaturePastel } from '@/domain/registry/feature-palette';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { WorkItemSelect, type PickerOption } from '../registry/WorkItemPickers';
import { WorkItemDependenciesSection } from '../dependencies/WorkItemDependenciesSection';
import { EditableText } from './WorkItemContent';
import { AuditTime } from './WorkItemFields';
import type { WorkItemPatch } from './WorkItemDetailView';
import styles from './work-items.module.css';

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
function dateLabel(iso: string) {
  return shortDate.format(new Date(iso + 'T00:00:00Z'));
}

export function available<T extends { id: string; isArchived?: boolean }>(
  options: readonly T[],
  selected: string | null,
) {
  return options
    .filter((option) => !option.isArchived || option.id === selected)
    .map((option) => ({
      ...option,
      recordStatus: option.isArchived ? 'archived' : undefined,
      disabled: option.isArchived,
    }));
}

export function SprintPicker({
  detail,
  patch,
  busy,
  variant,
}: {
  detail: WorkItemDetail;
  patch: (body: WorkItemPatch) => Promise<boolean>;
  busy: boolean;
  variant: 'field' | 'header';
}) {
  const options = available(detail.pickerOptions.sprints, detail.sprintId).map(
    (sprint) => ({
      ...sprint,
      group:
        detail.pickerOptions.pis.find(({ id }) => id === sprint.piId)?.name ??
        'Other PI',
      sublabel: `${dateLabel(sprint.startDate)} – ${dateLabel(sprint.endDate)}`,
    }),
  );
  return (
    <WorkItemSelect
      label="Sprint"
      variant={variant}
      value={detail.sprintId ?? ''}
      disabled={busy}
      options={[{ id: '', name: 'No sprint' }, ...options]}
      onChange={(id) => void patch({ sprintId: id || null })}
    />
  );
}

export function WorkItemPlanning({
  detail,
  patch,
  busy,
  draft,
  refresh,
}: {
  detail: WorkItemDetail;
  patch: (body: WorkItemPatch) => Promise<boolean>;
  busy: boolean;
  refresh?: () => void;
  draft?: { teams: readonly PickerOption[]; selectTeam: (id: string) => void };
}) {
  const { pickerOptions: options } = detail;
  const featureOptions = options.features
    .filter((option) => option.projectId === detail.projectId)
    .map((option) => ({
      id: option.id,
      name: `${option.featureKey} · ${option.name}`,
      color: getFeaturePastel(option.colorToken).swatch,
    }));
  const statusEvent = detail.history.find(({ eventType }) =>
    [
      'state_changed',
      'closed',
      'removed',
      'restored',
      'reopened',
      'type_changed',
      'team_moved',
      'created',
    ].includes(eventType),
  );
  return (
    <aside
      className={`${styles.column} ${styles.planning}`}
      aria-label="Planning and status"
    >
      <section>
        <h2>Planning</h2>
        <div className={styles.planningFields}>
          <div className={draft ? undefined : styles.projectField}>
            <WorkItemSelect
              label="Project"
              variant="field"
              value={detail.projectId}
              options={
                draft
                  ? options.projects
                  : options.projects.map(({ id, name }) => ({ id, name }))
              }
              disabled={busy}
              onChange={(projectId) => {
                if (projectId !== detail.projectId)
                  void patch({ projectId, featureId: null });
              }}
            />
          </div>
          {draft ? (
            <WorkItemSelect
              label="Team"
              variant="field"
              value={detail.teamId}
              options={draft.teams}
              disabled={busy}
              onChange={draft.selectTeam}
            />
          ) : (
            <div className={styles.readField}>
              <span>Team</span>
              <span>{detail.teamName}</span>
            </div>
          )}
          <WorkItemSelect
            label="Feature"
            variant="field"
            value={detail.featureId ?? ''}
            disabled={busy}
            options={[{ id: '', name: 'None' }, ...featureOptions]}
            onChange={(id) => void patch({ featureId: id || null })}
          />
          <WorkItemSelect
            label="Category"
            variant="field"
            value={detail.categoryId}
            options={available(options.categories, detail.categoryId).filter(
              (category) =>
                (category.layout === 'bug') === (detail.itemType === 'bug'),
            )}
            disabled={busy || Boolean(draft)}
            onChange={(id) => {
              if (id !== detail.categoryId) void patch({ categoryId: id });
            }}
          />
          <WorkItemSelect
            label="PI"
            variant="field"
            value={detail.piId ?? ''}
            disabled={busy}
            options={[
              { id: '', name: 'No PI' },
              ...available(options.pis, detail.piId),
            ]}
            onChange={(id) => {
              if (id !== (detail.piId ?? ''))
                void patch({ piId: id || null, sprintId: null });
            }}
          />
          <SprintPicker
            detail={detail}
            patch={patch}
            busy={busy}
            variant="field"
          />
          <label className={styles.readField}>
            <span>Target date</span>
            <input
              key={detail.targetDate ?? ''}
              type="date"
              defaultValue={detail.targetDate ?? ''}
              disabled={busy}
              onBlur={async (event) => {
                const field = event.currentTarget;
                const saved = detail.targetDate ?? '';
                if (field.validity.badInput) {
                  field.value = saved;
                  return;
                }
                const value = field.value;
                if (busy || value === saved) return;
                if (!(await patch({ targetDate: value || null }))) {
                  if (field.value === value) field.value = saved;
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.value = detail.targetDate ?? '';
                  event.currentTarget.blur();
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
            />
          </label>
          <WorkItemSelect
            label="Milestone"
            variant="field"
            value={detail.milestoneId ?? ''}
            disabled={busy}
            options={[
              { id: '', name: 'None' },
              ...options.milestones.map(({ id, name, date }) => ({
                id,
                name: `${name} · ${dateLabel(date)}`,
              })),
            ]}
            onChange={(id) => void patch({ milestoneId: id || null })}
          />
        </div>
        {detail.commitmentType === 'stretch' && (
          <EditableText
            label="Stretch reason"
            value={detail.stretchReason}
            save={(stretchReason) =>
              patch({ stretchReason: stretchReason || null })
            }
            busy={busy}
            heading="h3"
          />
        )}
        {detail.warnings.map(({ code, message }) => (
          <p className={styles.warning} key={code}>
            <KumikoIcon name="warning" size={15} />
            {message}
          </p>
        ))}
      </section>
      {!draft && (
        <>
          <section>
            <h2>Commitment trail</h2>
            <p className={styles.muted}>Commitment history is unavailable.</p>
          </section>
          {refresh && (
            <WorkItemDependenciesSection
              detail={detail}
              busy={busy}
              refresh={refresh}
            />
          )}
          <section>
            <h2>Status</h2>
            <label className={styles.blocked}>
              <input
                type="checkbox"
                role="switch"
                checked={detail.isBlocked}
                disabled={busy}
                onChange={(event) =>
                  void patch({
                    isBlocked: event.target.checked,
                    ...(event.target.checked ? {} : { blockedReason: null }),
                  })
                }
              />
              Blocked
            </label>
            {detail.isBlocked && (
              <EditableText
                label="Blocked reason"
                value={detail.blockedReason}
                save={(blockedReason) =>
                  patch({ blockedReason: blockedReason || null })
                }
                busy={busy}
                heading="h3"
              />
            )}
            <p className={styles.statusLine}>
              {detail.isRemoved ? (
                <GlossaryTerm termId="removed">Removed</GlossaryTerm>
              ) : (
                (detail.state?.name ?? 'Unknown state')
              )}
              {statusEvent && (
                <>
                  {' '}
                  · <AuditTime value={statusEvent.recordedAt} />
                </>
              )}
              {detail.removedReason && <> · {detail.removedReason}</>}
            </p>
          </section>
          <footer className={styles.muted}>
            {detail.layout === 'bug' ? 'Reported' : 'Created'}{' '}
            <AuditTime value={detail.createdAt} /> by{' '}
            {detail.createdByDisplayName} · Updated{' '}
            <AuditTime value={detail.updatedAt} /> by{' '}
            {detail.updatedByDisplayName}
          </footer>
        </>
      )}
    </aside>
  );
}
