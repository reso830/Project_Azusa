'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { AddDependencyDialog } from './AddDependencyDialog';
import { EditDependencyDialog } from './EditDependencyDialog';
import { timingPills } from './dependency-timing';
import s from './dependencies.module.css';
import type { DependencyRef } from './types';

type Dep = WorkItemDetail['dependencies']['predecessors'][number];

export function WorkItemDependenciesSection({
  detail,
  busy,
  refresh,
}: {
  detail: WorkItemDetail;
  busy: boolean;
  refresh: () => void;
}) {
  const [dialog, setDialog] = useState<'add' | DependencyRef>();
  const { predecessors, successors, external } = detail.dependencies;
  const internal = (label: 'Predecessor' | 'Successor', rows: Dep[]) =>
    rows.length > 0 && (
      <>
        <span className={s.group}>
          <GlossaryTerm termId={label.toLowerCase()}>{label}s</GlossaryTerm>
        </span>
        {rows.map((d) => (
          <div
            className={s.row}
            key={d.dependencyId}
            role="group"
            aria-label={label}
            data-removed={d.workItem.isRemoved}
          >
            <span className={s.key}>
              <Link href={`/work-items/${d.workItem.id}`}>
                {d.workItem.workItemKey}
              </Link>
            </span>
            <span className={s.title}>
              <button
                type="button"
                title={[d.displayName, d.note].filter(Boolean).join(' · ')}
                disabled={busy}
                onClick={() =>
                  setDialog({
                    kind: 'internal',
                    id: d.dependencyId,
                    fromWorkItemId:
                      label === 'Predecessor' ? d.workItem.id : detail.id,
                    toWorkItemId:
                      label === 'Predecessor' ? detail.id : d.workItem.id,
                  })
                }
              >
                {d.workItem.title}
              </button>
            </span>
            {d.workItem.isRemoved ? (
              <span className={s.pill} data-tone="muted">
                Removed
              </span>
            ) : d.timingStatus === 'late' ? (
              <span className={s.pill} data-tone="red">
                Late
              </span>
            ) : (
              <span className={s.pill} data-state={d.workItem.stateName}>
                {d.workItem.stateName}
              </span>
            )}
          </div>
        ))}
      </>
    );
  const empty = !predecessors.length && !successors.length && !external.length;
  return (
    <section className={s.section} aria-labelledby="dependencies-heading">
      <header>
        <h2 id="dependencies-heading">
          <GlossaryTerm termId="dependency">Dependencies</GlossaryTerm>
        </h2>
        <span />
        <button
          type="button"
          className={s.add}
          disabled={busy}
          onClick={() => setDialog('add')}
        >
          + Add link
        </button>
      </header>
      {empty && <p className={s.empty}>No dependencies</p>}
      {internal('Predecessor', predecessors)}
      {internal('Successor', successors)}
      {external.length > 0 && (
        <span className={s.group}>
          <GlossaryTerm termId="external-dependency">External</GlossaryTerm>
        </span>
      )}
      {external.map((e) => {
        const outgoing = e.direction === 'successor';
        const [label, tone] = outgoing
          ? timingPills[e.sprintTimingStatus]
          : [e.calendarStatus.label, e.calendarStatus.tone];
        return (
          <div className={s.row} key={e.externalDependencyId}>
            <span className={s.key}>
              <KumikoIcon
                name="dependency-external"
                size={20}
                label="Outside Azusa"
              />
            </span>
            <span className={s.title}>
              <button
                type="button"
                title={
                  outgoing
                    ? `Outgoing: ${e.provider} depends on us`
                    : `Incoming: we depend on ${e.provider}`
                }
                disabled={busy}
                onClick={() =>
                  setDialog({
                    kind: 'external',
                    id: e.externalDependencyId,
                    trainId: e.trainId,
                  })
                }
              >
                {e.title}
              </button>
            </span>
            <span className={s.pill} data-tone={tone}>
              {label}
            </span>
          </div>
        );
      })}
      {dialog === 'add' && (
        <AddDependencyDialog
          trainId={detail.trainId}
          thisItem={detail}
          scope={
            detail.piId
              ? { teamId: detail.teamId, piId: detail.piId }
              : undefined
          }
          close={() => setDialog(undefined)}
          saved={() => {
            setDialog(undefined);
            refresh();
          }}
        />
      )}
      {typeof dialog === 'object' && (
        <EditDependencyDialog
          dependency={dialog}
          close={() => setDialog(undefined)}
          saved={refresh}
        />
      )}
    </section>
  );
}
