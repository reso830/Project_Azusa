'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { BacklogRow, BacklogSection } from '@/domain/backlog';
import { resolveAvatarInk } from '@/domain/preferences/resolution';
import { KumikoIcon } from '../icons/KumikoIcon';
import { BacklogMoveMenu, type MoveBacklogRow } from './BacklogMoveMenu';
import styles from './backlog.module.css';

const displayDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date + 'T00:00:00Z'));

export function BacklogFlag({
  name,
  label,
  text,
  tone,
}: {
  name: 'flag-blocked' | 'flag-aging' | 'flag-missed' | 'commit-stretch';
  label: string;
  text?: string;
  tone?: 'amber' | 'red';
}) {
  return (
    <span
      className={styles.flag}
      data-tone={tone}
      data-icon={name}
      role="img"
      aria-label={label}
      tabIndex={0}
      data-tooltip={label}
      title={label}
    >
      <KumikoIcon size={16} name={name} />
      {text && <span aria-hidden="true">{text}</span>}
    </span>
  );
}

export function BacklogItemRow({
  item,
  section,
  sections,
  disabled,
  onFeature,
  onOpen,
  onMove,
}: {
  item: BacklogRow;
  section: BacklogSection;
  sections: BacklogSection[];
  disabled: boolean;
  onFeature: (id: string) => void;
  onOpen: (id: string) => void;
  onMove: MoveBacklogRow;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    disabled,
    data: { sectionKey: section.key, row: true },
  });
  const { feature } = item;
  const { aging, missedTarget, isBlocked, blockedReason } = item.flags;
  const showState =
    section.kind === 'current_sprint' || section.kind === 'ended_sprint';
  return (
    <li
      ref={setNodeRef}
      data-backlog-row={item.workItemKey}
      data-item-id={item.id}
      className={styles.row}
      data-dragging={isDragging || undefined}
      data-carried={item.carryOver.isCarriedOver || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        className={styles.drag}
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={`Reorder ${item.workItemKey}`}
      >
        <KumikoIcon name="drag" size={14} />
      </button>
      <span className={styles.key} title={item.category.name}>
        <i
          style={{ backgroundColor: item.category.color }}
          aria-hidden="true"
        />
        {item.workItemKey}
      </span>
      <span className={styles.itemTitle}>
        <button
          type="button"
          className={styles.titleButton}
          onClick={() => onOpen(item.id)}
          title={item.title}
        >
          {item.title}
        </button>
        {item.commitmentType === 'stretch' && (
          <BacklogFlag name="commit-stretch" label="Stretch" />
        )}
        {missedTarget && (
          <BacklogFlag
            name="flag-missed"
            label={`Missed target: ${displayDate(missedTarget.targetDate)}, ${missedTarget.daysLate} days late`}
            text={displayDate(missedTarget.targetDate)}
            tone="red"
          />
        )}
        {aging && (
          <BacklogFlag
            name="flag-aging"
            label={`Aging: ${aging.days} days in ${aging.stateName}`}
            text={`${aging.days}d`}
            tone={aging.severity}
          />
        )}
        {isBlocked && (
          <BacklogFlag
            name="flag-blocked"
            label={blockedReason ? `Blocked: ${blockedReason}` : 'Blocked'}
            tone="red"
          />
        )}
      </span>
      <span
        className={styles.feature}
        title={feature ? `${feature.featureKey} ${feature.name}` : 'No feature'}
      >
        <i
          style={
            feature
              ? {
                  backgroundColor: feature.color,
                  borderColor: feature.color,
                }
              : undefined
          }
          aria-hidden="true"
        />
        {feature ? (
          <button type="button" onClick={() => onFeature(feature.id)}>
            {feature.featureKey} {feature.name}
          </button>
        ) : (
          <span>No feature</span>
        )}
      </span>
      <span className={styles.state}>
        {showState && (
          <span
            style={{
              color:
                resolveAvatarInk(item.state.color) === '#FFFFFF'
                  ? item.state.color
                  : `color-mix(in srgb, ${item.state.color} 50%, #1A1B22)`,
            }}
          >
            {item.state.name}
          </span>
        )}
      </span>
      <span className={styles.owner}>
        {item.owner && (
          <span
            role="img"
            aria-label={item.owner.fullName}
            title={item.owner.fullName}
            style={{
              backgroundColor: item.owner.avatarColor,
              color: resolveAvatarInk(item.owner.avatarColor),
            }}
          >
            {item.owner.initials}
          </span>
        )}
      </span>
      <span className={styles.points}>
        {item.sizeSp === null
          ? '—'
          : `${String(item.sizeSp).padStart(2, '0')} SP`}
      </span>
      <BacklogMoveMenu
        item={item}
        section={section}
        sections={sections}
        disabled={disabled}
        onMove={onMove}
      />
    </li>
  );
}
