'use client';

import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { BacklogSection } from '@/domain/backlog';
import { KumikoIcon } from '../icons/KumikoIcon';
import { BacklogFlag, BacklogItemRow } from './BacklogItemRow';
import { type MoveBacklogRow } from './BacklogMoveMenu';
import styles from './backlog.module.css';

const monthDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
function dateRange(start: string, end: string) {
  const from = new Date(start + 'T00:00:00Z');
  const to = new Date(end + 'T00:00:00Z');
  return `${monthDay.format(from)} – ${start.slice(0, 7) === end.slice(0, 7) ? to.getUTCDate() : monthDay.format(to)}`;
}

const status = {
  ended_sprint: 'ENDED',
  current_sprint: 'CURRENT',
  upcoming_sprint: 'UPCOMING',
} as const;
export const sectionDropId = (key: string) => 'section:' + key;

export function BacklogSectionCard({
  section,
  sections,
  filtered,
  disabled,
  onOpen,
  onMove,
}: {
  section: BacklogSection;
  sections: BacklogSection[];
  filtered: boolean;
  disabled: boolean;
  onOpen: (id: string) => void;
  onMove: MoveBacklogRow;
}) {
  const [expanded, setExpanded] = useState(true);
  const { setNodeRef, isOver } = useDroppable({
    id: sectionDropId(section.key),
    disabled,
    data: { sectionKey: section.key, row: false },
  });
  const { flags } = section;
  const total = filtered
    ? `${section.filteredCount} of ${section.totalCount} items · ${section.filteredSp} of ${section.totalSp} SP`
    : `${section.totalCount} ${section.totalCount === 1 ? 'item' : 'items'} · ${section.totalSp} SP`;
  return (
    <section
      className={styles.section}
      aria-label={section.name}
      data-section-key={section.key}
      data-section-kind={section.kind}
      data-over={isOver || undefined}
      ref={setNodeRef}
    >
      <header className={styles.sectionHeader}>
        <h2>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <KumikoIcon
              name="chevron"
              size={14}
              className={expanded ? undefined : styles.collapsedChevron}
            />
            {section.name}
          </button>
        </h2>
        {section.scheduledStartDate && section.scheduledEndDate && (
          <span className={styles.dates}>
            {dateRange(section.scheduledStartDate, section.scheduledEndDate)}
          </span>
        )}
        {section.kind !== 'backlog' && (
          <span className={styles.pill} data-kind={section.kind}>
            {status[section.kind]}
          </span>
        )}
        {flags.blockedCount > 0 && (
          <BacklogFlag
            name="flag-blocked"
            label={`${flags.blockedCount} blocked`}
            text={String(flags.blockedCount)}
            tone="red"
          />
        )}
        {flags.missedTargetCount > 0 && (
          <BacklogFlag
            name="flag-missed"
            label={`${flags.missedTargetCount} missed targets`}
            text={String(flags.missedTargetCount)}
            tone="red"
          />
        )}
        {flags.agingCount > 0 && (
          <BacklogFlag
            name="flag-aging"
            label={`${flags.agingCount} aging`}
            text={String(flags.agingCount)}
            tone="amber"
          />
        )}
        <span className={styles.total}>{total}</span>
      </header>
      {expanded && (
        <>
          {section.sprintGoal !== null && (
            <p className={styles.goal}>
              <strong>SPRINT GOAL</strong> {section.sprintGoal}
            </p>
          )}
          <SortableContext
            items={section.items.map(({ id }) => id)}
            strategy={verticalListSortingStrategy}
          >
            {section.items.length > 0 ? (
              <ul className={styles.rows}>
                {section.items.map((item) => (
                  <BacklogItemRow
                    key={item.id}
                    item={item}
                    section={section}
                    sections={sections}
                    disabled={disabled}
                    onOpen={onOpen}
                    onMove={onMove}
                  />
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>
                {section.totalCount > 0
                  ? 'No matching items in this section.'
                  : 'Nothing here. Drag items in from another section.'}
              </p>
            )}
          </SortableContext>
        </>
      )}
    </section>
  );
}
