'use client';

import type {
  BacklogPlacement,
  BacklogRow,
  BacklogSection,
} from '@/domain/backlog';
import { RegistryMenu } from '../registry/RegistryMenu';
import { dateRange } from './dateRange';
import styles from './backlog.module.css';

export type MoveBacklogRow = (
  item: BacklogRow,
  section: BacklogSection,
  placement: BacklogPlacement,
) => void;

export function canMoveBetweenSections(
  item: BacklogRow,
  source: BacklogSection,
  destination: BacklogSection,
) {
  return (
    source.key === destination.key ||
    (item.state.slug !== 'closed' &&
      !source.isSprintStarted &&
      destination.acceptsIncomingMoves)
  );
}

export function anchorPlacement(
  mode: 'before' | 'after',
  anchor: BacklogRow,
): BacklogPlacement {
  return {
    mode,
    anchorItemId: anchor.id,
    expectedAnchorMutationVersion: anchor.mutationVersion,
  };
}

export function BacklogMoveMenu({
  item,
  section,
  sections,
  disabled,
  onMove,
}: {
  item: BacklogRow;
  section: BacklogSection;
  sections: BacklogSection[];
  disabled: boolean;
  onMove: MoveBacklogRow;
}) {
  const index = section.items.findIndex(({ id }) => id === item.id);
  const previous = section.items[index - 1];
  const next = section.items[index + 1];
  const destinations = sections.filter(
    (candidate) =>
      candidate.key !== section.key &&
      canMoveBetweenSections(item, section, candidate),
  );
  return (
    <RegistryMenu
      label={`Move ${item.workItemKey}`}
      className={styles.moveMenu}
      disabled={disabled}
    >
      {(close) => (
        <>
          <button
            type="button"
            disabled={!previous || disabled}
            onClick={() => {
              if (previous) {
                close();
                onMove(item, section, anchorPlacement('before', previous));
              }
            }}
          >
            Move up
          </button>
          <button
            type="button"
            disabled={!next || disabled}
            onClick={() => {
              if (next) {
                close();
                onMove(item, section, anchorPlacement('after', next));
              }
            }}
          >
            Move down
          </button>
          {(destinations.length > 0 ||
            (item.state.slug !== 'closed' &&
              !section.isSprintStarted &&
              section.kind !== 'ended_sprint')) && (
            <>
              <span className={styles.moveHeading}>Move to</span>
              {sections
                .filter(
                  (candidate) =>
                    (candidate.key === section.key &&
                      candidate.kind !== 'ended_sprint') ||
                    destinations.includes(candidate),
                )
                .map((candidate) => (
                  <button
                    type="button"
                    key={candidate.key}
                    aria-label={candidate.name}
                    data-current={candidate.key === section.key || undefined}
                    disabled={candidate.key === section.key || disabled}
                    onClick={() => {
                      close();
                      onMove(item, candidate, { mode: 'end' });
                    }}
                  >
                    <span>{candidate.name}</span>
                    <small>
                      {candidate.key === section.key
                        ? 'Here now'
                        : candidate.scheduledStartDate &&
                            candidate.scheduledEndDate
                          ? dateRange(
                              candidate.scheduledStartDate,
                              candidate.scheduledEndDate,
                            )
                          : 'Unscheduled'}
                    </small>
                  </button>
                ))}
            </>
          )}
        </>
      )}
    </RegistryMenu>
  );
}
