'use client';

import { useState } from 'react';
import {
  cycleChecklistStatus,
  getVisibleChecklistKinds,
  type ChecklistKind,
  type ChecklistStatus,
} from '@/domain/work-items/checklists';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import {
  InlineEntry,
  WorkItemTabs,
  type WorkItemWrite,
} from './WorkItemFields';
import styles from './work-items.module.css';

const labels = {
  ac: 'Acceptance criteria',
  dor: 'Definition of Ready',
  dod: 'Definition of Done',
};
const statuses: Record<ChecklistStatus, string> = {
  not_done: 'Not done',
  done: 'Done',
  na: 'N/A',
};

export function ChecklistTabs({
  layout,
  checklists,
  write,
  busy,
  draft = false,
}: Pick<WorkItemDetail, 'layout' | 'checklists'> & {
  write: WorkItemWrite;
  busy: boolean;
  draft?: boolean;
}) {
  const kinds = getVisibleChecklistKinds(layout);
  const [selected, select] = useState<ChecklistKind>();
  const [editing, edit] = useState<string>();
  const kind = selected && kinds.includes(selected) ? selected : kinds[0]!;
  const rows = checklists[kind]?.items ?? [];
  const tabs = kinds.map((id) => ({
    id,
    label: labels[id],
    count: `${checklists[id]?.completed ?? 0}/${checklists[id]?.applicable ?? 0}`,
  }));
  return (
    <section aria-label="Checklists">
      <WorkItemTabs
        label="Checklist type"
        tabs={tabs}
        value={kind}
        select={(id) => {
          edit(undefined);
          select(id);
        }}
      >
        {kind !== 'ac' && (
          <div className={styles.definition}>
            <GlossaryTerm
              termId={
                kind === 'dor' ? 'definition-of-ready' : 'definition-of-done'
              }
            >
              {labels[kind]}
            </GlossaryTerm>
          </div>
        )}
        {rows.length ? (
          <ul className={styles.rows} role="list">
            {rows.map(({ id, label, status, source }) => (
              <li key={id} className={styles.checkRow}>
                {editing === id ? (
                  <InlineEntry
                    label="Checklist item"
                    initial={label}
                    submitLabel="Save"
                    cancel={() => edit(undefined)}
                    busy={busy}
                    save={(next) =>
                      next
                        ? write('PATCH', `/checklists/${id}`, { label: next })
                        : Promise.resolve(false)
                    }
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={
                        status === 'na' ? 'mixed' : status === 'done'
                      }
                      className={styles.check}
                      data-status={status}
                      aria-label={`${label}, ${statuses[status]}`}
                      disabled={busy || draft}
                      onClick={() =>
                        void write('PATCH', `/checklists/${id}`, {
                          status: cycleChecklistStatus(status),
                        })
                      }
                    >
                      <span aria-hidden="true">
                        {status === 'done' ? (
                          <KumikoIcon name="check" size={13} />
                        ) : status === 'na' ? (
                          '−'
                        ) : null}
                      </span>
                      <span>{label}</span>
                    </button>
                    {status === 'na' && <small>N/A</small>}
                    {source === 'custom' && (
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          aria-label={`Edit ${label}`}
                          disabled={busy}
                          onClick={() => edit(id)}
                        >
                          <KumikoIcon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${label}`}
                          disabled={busy}
                          onClick={() =>
                            void write('DELETE', `/checklists/${id}`)
                          }
                        >
                          <KumikoIcon name="close" size={14} />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>No checklist items yet.</p>
        )}
        {draft && kind !== 'ac' ? null : editing === 'new' ? (
          <InlineEntry
            label="New checklist item"
            submitLabel="Add item"
            cancel={() => edit(undefined)}
            busy={busy}
            save={(label) =>
              write('POST', '/checklists', { checklistKind: kind, label })
            }
          />
        ) : (
          <button
            type="button"
            className={styles.accent}
            disabled={busy}
            onClick={() => edit('new')}
          >
            <KumikoIcon name="add" size={14} />
            Add item
          </button>
        )}
      </WorkItemTabs>
    </section>
  );
}
