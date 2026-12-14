import type { DroppedFieldsSnapshot } from '@/domain/work-items/conversion';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { AuditTime } from './WorkItemFields';
import styles from './work-items.module.css';

const fieldLabels: Record<string, string> = {
  asA: 'As a',
  iWant: 'I want to',
  soThat: 'So that',
  severity: 'Severity',
  environment: 'Environment',
  version: 'Version',
  deviceOs: 'Device / OS',
  expectedResult: 'Expected result',
  actualResult: 'Actual result',
  rootCauseType: 'Root cause type',
  rootCause: 'Root cause',
};
const checklistStatus = { not_done: 'Not done', done: 'Done', na: 'N/A' };

function DroppedFields({ snapshot }: { snapshot: DroppedFieldsSnapshot }) {
  const lists = [
    ['Acceptance criteria', snapshot.acceptanceCriteria],
    ['Definition of Ready', snapshot.readinessChecklist],
    ['Definition of Done', snapshot.doneChecklist],
  ] as const;
  return (
    <details className={styles.snapshot}>
      <summary>Dropped fields</summary>
      {[snapshot.userStory, snapshot.bug].map(
        (fields, i) =>
          fields && (
            <dl key={i}>
              {Object.entries(fields).map(([name, value]) => (
                <div key={name}>
                  <dt>{fieldLabels[name] ?? name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ),
      )}
      {snapshot.reproSteps && (
        <>
          <h3>Steps to reproduce</h3>
          <ol>
            {snapshot.reproSteps.map(({ stepText, sortOrder }) => (
              <li key={sortOrder}>{stepText}</li>
            ))}
          </ol>
        </>
      )}
      {lists.map(([label, entries]) =>
        entries?.length ? (
          <section key={label}>
            <h3>{label}</h3>
            <ul>
              {entries.map(({ label: text, status, source, sortOrder }) => (
                <li key={sortOrder}>
                  {text}{' '}
                  <small>
                    · {checklistStatus[status]} ·{' '}
                    {source === 'template' ? 'Team template' : 'Custom'}
                  </small>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </details>
  );
}

export function HistoryTimeline({ history }: Pick<WorkItemDetail, 'history'>) {
  return (
    <section aria-label="History timeline">
      {history.length ? (
        <ol className={styles.timeline} role="list">
          {history.map((event) => (
            <li key={event.id}>
              <strong>{event.summary}</strong>
              <div className={styles.muted}>
                {event.actorDisplayName} ·{' '}
                <AuditTime value={event.recordedAt} />
              </div>
              {event.eventType === 'type_changed' &&
                event.payloadJson.droppedSnapshot && (
                  <DroppedFields snapshot={event.payloadJson.droppedSnapshot} />
                )}
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.muted}>No history yet.</p>
      )}
    </section>
  );
}
