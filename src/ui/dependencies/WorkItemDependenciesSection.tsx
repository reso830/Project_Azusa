'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import w from '../work-items/work-items.module.css';
import { AddDependencyDialog } from './AddDependencyDialog';
import { EditExternalDependencyModal } from './EditExternalDependencyModal';
import s from './dependencies.module.css';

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
  const { timeZone } = useOrganizationContext();
  const [dialog, setDialog] = useState<
    'add' | { external: string; trainId: string }
  >();
  const [error, setError] = useState('');
  const { predecessors, successors, external } = detail.dependencies;
  const sprints = detail.pickerOptions.sprints.map(({ id, name }) => ({
    id,
    name,
  }));
  async function remove(path: string) {
    setError('');
    try {
      await api(path, undefined, 'DELETE');
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Remove failed.');
    }
  }
  const done = () => {
    setDialog(undefined);
    refresh();
  };
  const internal = (label: string, rows: Dep[]) =>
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
            <span className={s.key}>{d.workItem.workItemKey}</span>
            <span className={s.title}>
              <Link
                href={`/work-items/${d.workItem.id}`}
                title={[d.displayName, d.note].filter(Boolean).join(' · ')}
              >
                {d.workItem.title}
              </Link>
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
            <span className={s.actions}>
              <button
                type="button"
                aria-label={`Remove dependency ${d.displayName}`}
                disabled={busy}
                onClick={() =>
                  void remove(`/api/dependencies/${d.dependencyId}`)
                }
              >
                <KumikoIcon name="close" size={14} />
              </button>
            </span>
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
        <>
          {external.map((e) => (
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
                  onClick={() =>
                    setDialog({
                      external: e.externalDependencyId,
                      trainId: e.trainId,
                    })
                  }
                >
                  {e.title}
                </button>
              </span>
              <span className={s.pill} data-tone={e.calendarStatus.tone}>
                {e.calendarStatus.label}
              </span>
              <span className={s.actions}>
                <button
                  type="button"
                  aria-label={`Unlink ${e.title}`}
                  disabled={busy}
                  onClick={() =>
                    void remove(
                      `/api/external-dependencies/${e.externalDependencyId}/links/${detail.id}`,
                    )
                  }
                >
                  <KumikoIcon name="close" size={14} />
                </button>
              </span>
            </div>
          ))}
        </>
      )}
      {error && (
        <p role="alert" className={w.error}>
          {error}
        </p>
      )}
      {dialog === 'add' && (
        <AddDependencyDialog
          mode="work_item"
          trainId={detail.trainId}
          piId={detail.piId}
          workItemId={detail.id}
          workItemKey={detail.workItemKey}
          sprints={sprints}
          timeZone={timeZone}
          close={() => setDialog(undefined)}
          saved={done}
        />
      )}
      {typeof dialog === 'object' && (
        <EditExternalDependencyModal
          externalDependencyId={dialog.external}
          trainId={dialog.trainId}
          // A record kept from a previous ART (OD2) only offers its current Sprint.
          sprints={dialog.trainId === detail.trainId ? sprints : []}
          timeZone={timeZone}
          close={() => setDialog(undefined)}
          saved={refresh}
        />
      )}
    </section>
  );
}
