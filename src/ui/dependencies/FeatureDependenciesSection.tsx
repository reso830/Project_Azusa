'use client';

import { useEffect, useState } from 'react';
import type { FeatureDependenciesView } from '@/domain/dependencies';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { KumikoIconName } from '../icons/kumiko-icons';
import { api } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import type { SprintOption } from './AddDependencyDialog';
import { EditExternalDependencyModal } from './EditExternalDependencyModal';
import s from './dependencies.module.css';

const pills = {
  on_time: ['On time', 'green'],
  same_sprint: ['Same Sprint', 'amber'],
  late: ['Late', 'red'],
  arrived: ['Arrived', 'green'],
  not_evaluable: ['Not evaluable', 'muted'],
} as const;

type Row = {
  key: string;
  icon: KumikoIconName;
  tip: string;
  text: string;
  status: keyof typeof pills;
  open: () => void;
};

export function FeatureDependenciesSection({
  dependencies,
  trainId,
  piId,
  open,
  reload,
}: {
  dependencies: FeatureDependenciesView;
  trainId: string;
  piId: string | null;
  open: (workItemId: string) => void;
  reload: () => void;
}) {
  const { timeZone } = useOrganizationContext();
  const [external, setExternal] = useState<{ id: string; trainId: string }>();
  const [sprints, setSprints] = useState<SprintOption[]>([]);
  useEffect(() => {
    if (external?.trainId !== trainId || !piId) return;
    const a = new AbortController();
    api<SprintOption[]>(`pis/${piId}/iterations`, a.signal).then(
      (rows) => setSprints(rows.map(({ id, name }) => ({ id, name }))),
      () => {},
    );
    return () => a.abort();
  }, [external, piId, trainId]);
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
      text: `${r.fromWorkItem.title} for ${r.toWorkItem.workItemKey} · ${r[other].teamName} · ${r.fromWorkItem.sprintName ?? 'Backlog'}`,
      status: r.timingStatus,
      // Open the child that belongs to this Feature.
      open: () =>
        open(other === 'fromWorkItem' ? r.toWorkItem.id : r.fromWorkItem.id),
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
      tip: `External: we depend on ${e.provider}`,
      text: `${e.title} for ${e.consumingWorkItem.workItemKey} · ${e.provider} · ${e.landingSprintName ?? e.consumingWorkItem.sprintName ?? 'No Sprint'}`,
      status: e.sprintTimingStatus,
      open: () =>
        setExternal({ id: e.externalDependencyId, trainId: e.trainId }),
    })),
  ];
  return (
    <>
      <section className={s.section} aria-labelledby="feature-dependencies">
        <h2 id="feature-dependencies">Linked</h2>
        <span className={s.group}>
          <GlossaryTerm termId="dependency">Dependencies</GlossaryTerm>
        </span>
        {rows.length === 0 && <p className={s.empty}>No dependencies</p>}
        {rows.map((r) => (
          <button
            key={r.key}
            type="button"
            className={s.featureRow}
            onClick={r.open}
          >
            <span title={r.tip}>
              <KumikoIcon name={r.icon} size={18} label={r.tip} />
            </span>
            <span>{r.text}</span>
            <span className={s.tint} data-tone={pills[r.status][1]}>
              {pills[r.status][0]}
            </span>
          </button>
        ))}
      </section>
      {external && (
        <EditExternalDependencyModal
          externalDependencyId={external.id}
          trainId={external.trainId}
          sprints={external.trainId === trainId ? sprints : []}
          timeZone={timeZone}
          close={() => setExternal(undefined)}
          saved={reload}
        />
      )}
    </>
  );
}
