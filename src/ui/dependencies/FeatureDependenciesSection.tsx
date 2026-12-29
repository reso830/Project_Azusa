'use client';

import { useState, type ReactNode } from 'react';
import type { FeatureDependenciesView } from '@/domain/dependencies';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { KumikoIconName } from '../icons/kumiko-icons';
import { timingPills } from './dependency-timing';
import { EditDependencyDialog } from './EditDependencyDialog';
import s from './dependencies.module.css';
import type { DependencyRef } from './types';

type Row = {
  key: string;
  icon: KumikoIconName;
  tip: string;
  name: string;
  nameTip: string;
  verb: 'for' | 'waits on';
  item: { id: string; workItemKey: string };
  detail: string;
  status: keyof typeof timingPills;
  edit: DependencyRef;
};

export function FeatureDependenciesSection({
  dependencies,
  open,
  reload,
  objectives,
  risks,
}: {
  dependencies: FeatureDependenciesView;
  open: (workItemId: string) => void;
  reload: () => void;
  objectives: ReactNode;
  risks: ReactNode;
}) {
  const [editing, setEditing] = useState<DependencyRef>();
  const internal = (
    rows: FeatureDependenciesView['internal'],
    icon: KumikoIconName,
    tip: (r: (typeof rows)[number]) => string,
    other: 'fromWorkItem' | 'toWorkItem',
  ): Row[] =>
    rows.map((r) => ({
      key: r.dependencyId,
      icon,
      tip: tip(r),
      name: r.fromWorkItem.title,
      nameTip: r.displayName,
      verb: 'for',
      item: r.toWorkItem,
      detail: `${r[other].teamName} · ${r.fromWorkItem.sprintName ?? 'Backlog'}`,
      status: r.timingStatus,
      edit: {
        kind: 'internal',
        id: r.dependencyId,
        fromWorkItemId: r.fromWorkItem.id,
        toWorkItemId: r.toWorkItem.id,
      },
    }));
  const rows: Row[] = [
    ...internal(
      dependencies.internal,
      'delivery-flow',
      () => 'Internal: both items are in this Feature',
      'fromWorkItem',
    ),
    ...internal(
      dependencies.incoming,
      'dependency',
      (r) => `Incoming: we depend on ${r.fromWorkItem.teamName}`,
      'fromWorkItem',
    ),
    ...internal(
      dependencies.outgoing,
      'arrow-right',
      (r) => `Outgoing: ${r.toWorkItem.teamName} depends on us`,
      'toWorkItem',
    ),
    ...dependencies.external.map((e) => ({
      key: e.externalDependencyId + e.consumingWorkItem.id,
      icon: 'dependency-external' as const,
      tip:
        e.direction === 'successor'
          ? `Outgoing external: ${e.provider} depends on us`
          : `External: we depend on ${e.provider}`,
      name: e.title,
      nameTip: e.title,
      verb:
        e.direction === 'successor' ? ('waits on' as const) : ('for' as const),
      item: e.consumingWorkItem,
      detail: `${e.provider} · ${e.landingSprintName ?? e.consumingWorkItem.sprintName ?? 'No Sprint'}`,
      status: e.sprintTimingStatus,
      edit: {
        kind: 'external' as const,
        id: e.externalDependencyId,
        trainId: e.trainId,
      },
    })),
  ];
  return (
    <>
      <section className={s.section} aria-labelledby="feature-dependencies">
        <h2 id="feature-dependencies">Linked</h2>
        {objectives}
        <span className={s.group}>
          <GlossaryTerm termId="dependency">Dependencies</GlossaryTerm>
        </span>
        {rows.length === 0 && <p className={s.empty}>No dependencies</p>}
        {rows.map((r) => (
          <div key={r.key} className={s.featureRow}>
            <span title={r.tip}>
              <KumikoIcon name={r.icon} size={18} label={r.tip} />
            </span>
            <span className={s.featureText}>
              <button
                type="button"
                title={r.nameTip}
                onClick={() => setEditing(r.edit)}
              >
                {r.name}
              </button>
              <span>{r.verb}</span>
              <button type="button" onClick={() => open(r.item.id)}>
                {r.item.workItemKey}
              </button>
              <span title={r.detail}>· {r.detail}</span>
            </span>
            <span className={s.tint} data-tone={timingPills[r.status][1]}>
              {timingPills[r.status][0]}
            </span>
          </div>
        ))}
        {risks}
      </section>
      {editing && (
        <EditDependencyDialog
          dependency={editing}
          close={() => setEditing(undefined)}
          saved={reload}
        />
      )}
    </>
  );
}
