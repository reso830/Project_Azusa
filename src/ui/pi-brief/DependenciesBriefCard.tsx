'use client';

import { useState } from 'react';
import type { PiBriefDependencyItem } from '@/domain/pi-brief';
import { AddDependencyDialog } from '../dependencies/AddDependencyDialog';
import d from '../dependencies/dependencies.module.css';
import { EditDependencyDialog } from '../dependencies/EditDependencyDialog';
import type { DependencyRef } from '../dependencies/types';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { WorkItemModal } from '../work-items/WorkItemModal';
import type { CardProps } from './BriefFields';
import { BriefTooltip } from './BriefTooltip';
import s from './pi-brief.module.css';

function toRef(row: PiBriefDependencyItem): DependencyRef {
  return row.kind === 'external'
    ? { kind: 'external', id: row.dependencyId, trainId: row.trainId }
    : {
        // Either end finds the link, so the local item stands for both.
        kind: 'internal',
        id: row.dependencyId,
        fromWorkItemId: row.workItem.id,
        toWorkItemId: row.workItem.id,
      };
}

function describe(row: PiBriefDependencyItem) {
  const external = row.kind === 'external';
  if (row.direction === 'in')
    return {
      name: row.displayName,
      verb: 'for',
      tip: `Incoming: we depend on ${row.counterpartLabel}${external ? ' (outside Azusa)' : ''}`,
    };
  const ownKey = row.workItem.workItemKey + ' ';
  return {
    // The default name starts with our own key, which the row already shows.
    name: row.displayName.startsWith(ownKey)
      ? row.displayName.slice(ownKey.length)
      : row.displayName,
    verb: external ? 'waits on' : 'from',
    tip: `Outgoing: ${row.counterpartLabel}${external ? ' (outside Azusa)' : ''} depends on us`,
  };
}

export function DependenciesBriefCard({ view, reload, saved }: CardProps) {
  const { team, pi, train, readOnly } = view.context;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<DependencyRef>();
  const [workItem, setWorkItem] = useState<string>();
  const refresh = () => {
    // A failed read is shown in place of the cards.
    reload().catch(() => {});
  };
  return (
    <section aria-labelledby="brief-dependencies" className={s.card}>
      <header>
        <h2 id="brief-dependencies">
          <GlossaryTerm termId="dependency">Dependencies</GlossaryTerm>
        </h2>
        {!readOnly && (
          <button
            type="button"
            className={s.add}
            aria-haspopup="dialog"
            onClick={() => setAdding(true)}
          >
            + Dependency
          </button>
        )}
      </header>
      {view.dependencies.items.length === 0 ? (
        <p className={s.empty}>No cross-team or external dependencies.</p>
      ) : (
        <div role="table" aria-label="Dependencies" className={s.dependencies}>
          <div role="rowgroup">
            <div role="row" className={`${s.dependencyRow} ${s.columns}`}>
              <span role="columnheader">
                <span className={s.visuallyHidden}>Direction</span>
              </span>
              <span role="columnheader">Dependency</span>
              <span role="columnheader">Team</span>
              <span role="columnheader">Target</span>
              <span role="columnheader">Status</span>
            </div>
          </div>
          <div role="rowgroup" tabIndex={0} aria-label="Dependency rows">
            {view.dependencies.items.map((row) => {
              const { name, verb, tip } = describe(row);
              return (
                <div
                  key={row.dependencyId + row.workItem.id}
                  role="row"
                  className={s.dependencyRow}
                >
                  <span role="cell">
                    <BriefTooltip className={s.direction} label={tip} tip={tip}>
                      <KumikoIcon
                        name={
                          row.direction === 'in'
                            ? 'direction-in'
                            : 'direction-out'
                        }
                        size={14}
                      />
                      {row.direction === 'in' ? 'In' : 'Out'}
                    </BriefTooltip>
                  </span>
                  <span role="cell" className={s.dependencyName}>
                    {readOnly ? (
                      <span title={row.displayName}>{name}</span>
                    ) : (
                      <button
                        type="button"
                        title={row.displayName}
                        aria-haspopup="dialog"
                        onClick={() => setEditing(toRef(row))}
                      >
                        {name}
                      </button>
                    )}
                    <span>{verb}</span>
                    <button
                      type="button"
                      title={row.workItem.title}
                      onClick={() => setWorkItem(row.workItem.id)}
                    >
                      {row.workItem.workItemKey}
                    </button>
                  </span>
                  <span role="cell" title={row.counterpartLabel}>
                    <b>{row.counterpartLabel}</b>
                  </span>
                  <span role="cell" title={row.targetSprintName ?? undefined}>
                    {row.targetSprintName ?? '—'}
                  </span>
                  <span role="cell" className={s.dependencyStatus}>
                    {row.statusTooltip ? (
                      <BriefTooltip
                        className={d.tint}
                        tone={row.statusTone}
                        label={`${row.statusLabel}. ${row.statusTooltip}`}
                        tip={row.statusTooltip}
                      >
                        {row.statusLabel}
                      </BriefTooltip>
                    ) : (
                      <span className={d.tint} data-tone={row.statusTone}>
                        {row.statusLabel}
                      </span>
                    )}
                    {row.predecessorIsDone && (
                      <BriefTooltip
                        className={s.done}
                        label="Done. The predecessor is already done"
                        tip="The predecessor is already done"
                      >
                        <KumikoIcon name="check" size={12} />
                        Done
                      </BriefTooltip>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {adding && (
        <AddDependencyDialog
          trainId={train.id}
          scope={{ teamId: team.id, piId: pi.id }}
          fromBrief
          close={() => setAdding(false)}
          saved={() => {
            setAdding(false);
            saved('Dependency added');
          }}
        />
      )}
      {editing && (
        <EditDependencyDialog
          dependency={editing}
          close={() => setEditing(undefined)}
          saved={refresh}
        />
      )}
      {workItem && (
        <WorkItemModal
          workItemId={workItem}
          onClose={() => setWorkItem(undefined)}
          onMutated={refresh}
        />
      )}
    </section>
  );
}
