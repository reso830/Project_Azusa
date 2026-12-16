'use client';

import { useState } from 'react';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { KumikoIcon } from '../icons/KumikoIcon';
import { InlineEntry, type WorkItemWrite } from './WorkItemFields';
import styles from './work-items.module.css';

export function ReproStepsEditor({
  reproSteps,
  write,
  busy,
}: Pick<WorkItemDetail, 'reproSteps'> & {
  write: WorkItemWrite;
  busy: boolean;
}) {
  const [editing, edit] = useState<string>();
  function move(from: number, to: number) {
    const ids = reproSteps.map(({ id }) => id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void write('PUT', '/repro-steps', { orderedIds: ids });
  }
  return (
    <section aria-label="Steps to reproduce">
      <header className={styles.sectionHeading}>
        <h2>Steps to reproduce</h2>
        <small>
          {reproSteps.length} {reproSteps.length === 1 ? 'step' : 'steps'}
        </small>
      </header>
      <ol className={styles.rows} role="list">
        {reproSteps.map(({ id, stepText }, i) => (
          <li key={id} className={styles.stepRow}>
            <span className={styles.stepNumber} aria-hidden="true">
              {i + 1}
            </span>
            {editing === id ? (
              <InlineEntry
                label={`Step ${i + 1}`}
                initial={stepText}
                submitLabel="Save"
                cancel={() => edit(undefined)}
                busy={busy}
                save={(next) =>
                  next
                    ? write('PATCH', `/repro-steps/${id}`, { stepText: next })
                    : Promise.resolve(false)
                }
              />
            ) : (
              <>
                <span>{stepText}</span>
                <div className={styles.rowActions}>
                  <button
                    type="button"
                    aria-label={`Edit step ${i + 1}`}
                    disabled={busy}
                    onClick={() => edit(id)}
                  >
                    <KumikoIcon name="edit" size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move step ${i + 1} up`}
                    disabled={busy || i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    <KumikoIcon
                      name="chevron"
                      className={styles.up}
                      size={14}
                    />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move step ${i + 1} down`}
                    disabled={busy || i + 1 === reproSteps.length}
                    onClick={() => move(i, i + 1)}
                  >
                    <KumikoIcon name="chevron" size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove step ${i + 1}`}
                    disabled={busy}
                    onClick={() => void write('DELETE', `/repro-steps/${id}`)}
                  >
                    <KumikoIcon name="close" size={14} />
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
      {editing === 'new' ? (
        <InlineEntry
          label="New step"
          submitLabel="Add step"
          cancel={() => edit(undefined)}
          busy={busy}
          prefix={
            <span className={styles.nextStep} aria-hidden="true">
              {reproSteps.length + 1}
            </span>
          }
          save={(stepText) => write('POST', '/repro-steps', { stepText })}
        />
      ) : (
        <button
          type="button"
          className={styles.accent}
          disabled={busy}
          onClick={() => edit('new')}
        >
          <KumikoIcon name="add" size={14} />
          Add step
        </button>
      )}
    </section>
  );
}
