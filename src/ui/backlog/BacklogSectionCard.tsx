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

import { dateRange } from './dateRange';
const status = {
  ended_sprint: 'ENDED',
  current_sprint: 'CURRENT',
  upcoming_sprint: 'UPCOMING',
} as const;
export const sectionDropId = (key: string) => 'section:' + key;

export function BacklogSectionCard({
  section,
  sections,
  disabled,
  onFeature,
  onOpen,
  onMove,
}: {
  section: BacklogSection;
  sections: BacklogSection[];
  disabled: boolean;
  onFeature: (id: string) => void;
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
  const current = section.kind === 'current_sprint';
  const canPlan =
    section ===
    sections.find((candidate) => candidate.kind === 'upcoming_sprint');
  const total = `${section.totalCount} ${section.totalCount === 1 ? 'item' : 'items'} · ${section.totalSp} SP`;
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
        {(current || canPlan) && (
          <button
            type="button"
            className={styles.sectionAction}
            disabled
            aria-label={
              current ? 'Open the Sprint board' : 'Plan ' + section.name
            }
            title={current ? 'Open the Sprint board' : 'Plan ' + section.name}
          >
            <KumikoIcon name={current ? 'iteration' : 'capacity'} size={24} />
          </button>
        )}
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
                    onFeature={onFeature}
                    onOpen={onOpen}
                    onMove={onMove}
                  />
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>
                Nothing here. Drag items in from another section.
              </p>
            )}
          </SortableContext>
        </>
      )}
    </section>
  );
}
