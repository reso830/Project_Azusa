'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { WorkflowState } from '@/domain/work-items/constants';
import { deriveWorkItemTypeFromCategory } from '@/domain/work-items/layout';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { api, ApiRequestError } from '../organization/controls';
import { WorkItemSelect } from '../registry/WorkItemPickers';
import {
  readDevelopmentCategories,
  WorkItemActionForm,
  workItemPath,
  type ActionDialogProps,
  type DevelopmentCategory,
} from './WorkItemActionForm';
import styles from './work-items.module.css';

type Preview = {
  confirmationToken: string;
  keptFields: string[];
  droppedFields: {
    field: string;
    label: string;
    content: unknown;
    count?: number;
  }[];
  stateMapping: { fromState: WorkflowState; toState: WorkflowState };
};

const fieldNames: Record<string, string> = {
  asA: 'As a',
  iWant: 'I want to',
  soThat: 'So that',
  stepText: 'Step',
  label: 'Item',
  status: 'Status',
  source: 'Source',
  deviceOs: 'Device / OS',
  expectedResult: 'Expected result',
  actualResult: 'Actual result',
  rootCauseType: 'Root cause type',
  rootCause: 'Root cause',
};
const values: Record<string, string> = {
  not_done: 'Not done',
  done: 'Done',
  na: 'N/A',
};
function content(value: unknown): ReactNode {
  if (Array.isArray(value))
    return (
      <ul>
        {value.map((row, index) => (
          <li key={index}>{content(row)}</li>
        ))}
      </ul>
    );
  if (typeof value === 'object' && value !== null)
    return (
      <dl>
        {Object.entries(value)
          .filter(([key]) => key !== 'sortOrder' && key !== 'checklistKind')
          .map(([key, entry]) => (
            <div key={key}>
              <dt>{fieldNames[key] ?? key}</dt>
              <dd>{content(entry)}</dd>
            </div>
          ))}
      </dl>
    );
  const text = String(value ?? '');
  return values[text] ?? text;
}

export function ChangeTypeDialog({
  detail,
  clockQuery,
  close,
  saved,
}: ActionDialogProps) {
  const [categories, setCategories] = useState<DevelopmentCategory[]>();
  const [requested, setRequested] = useState<string>();
  const [result, setResult] = useState<{
    id: string;
    preview?: Preview;
    error?: string;
  }>();
  const [attempt, retry] = useState(0);
  const [loadError, setLoadError] = useState('');
  const target = detail.itemType === 'bug' ? 'story' : 'bug';
  const title = target === 'bug' ? 'Change to a bug?' : 'Change to a story?';
  const path = workItemPath(detail.id) + '/change-type' + clockQuery;
  useEffect(() => {
    const controller = new AbortController();
    readDevelopmentCategories(detail.trainId, controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted)
          setCategories(
            rows.filter(
              (row) => deriveWorkItemTypeFromCategory(row) === target,
            ),
          );
      },
      (cause: Error) => {
        if (!controller.signal.aborted) setLoadError(cause.message);
      },
    );
    return () => controller.abort();
  }, [detail.trainId, target]);
  const id = requested ?? categories?.[0]?.id;
  useEffect(() => {
    if (!id || detail.isRemoved) return;
    const controller = new AbortController();
    api<Preview>(path, controller.signal, 'POST', {
      targetCategoryId: id,
      preview: true,
    }).then(
      (preview) => {
        if (!controller.signal.aborted) setResult({ id, preview });
      },
      (cause: Error) => {
        if (!controller.signal.aborted) setResult({ id, error: cause.message });
      },
    );
    return () => controller.abort();
  }, [detail.isRemoved, path, id, attempt]);
  const preview = result?.id === id ? result?.preview : undefined;
  const issue =
    loadError ||
    (result?.id === id && result?.error) ||
    (categories?.length === 0
      ? 'This ART has no eligible category for the new type.'
      : undefined);
  return (
    <WorkItemActionForm
      title={title}
      label={`Change to ${target}`}
      close={close}
      disabled={!preview || detail.isRemoved}
      issue={issue || undefined}
      submit={async () => {
        if (!id || !preview) return;
        try {
          saved(
            await api<WorkItemDetail>(path, undefined, 'POST', {
              targetCategoryId: id,
              confirmationToken: preview.confirmationToken,
            }),
          );
        } catch (cause) {
          if (cause instanceof ApiRequestError && cause.status === 409) {
            setResult(undefined);
            retry((value) => value + 1);
            throw new Error(
              'The work item changed. Review the refreshed preview before confirming again.',
            );
          }
          throw cause;
        }
      }}
    >
      <WorkItemSelect
        label="Category"
        variant="field"
        value={id ?? ''}
        disabled={!categories?.length}
        options={categories ?? []}
        onChange={(next) => {
          if (next !== id) {
            setRequested(next);
            setResult(undefined);
          }
        }}
      />
      {!preview && !issue && <p role="status">Loading conversion preview…</p>}
      {preview && (
        <>
          <div className={styles.previewGrid}>
            <section>
              <h4>Kept</h4>
              <ul>
                {preview.keptFields.map((field) => (
                  <li key={field}>{field}</li>
                ))}
              </ul>
            </section>
            <section>
              <h4>Dropped</h4>
              {preview.droppedFields.length ? (
                preview.droppedFields.map((field) => (
                  <div className={styles.droppedField} key={field.field}>
                    <strong>
                      {field.label}
                      {field.count ? ` (${field.count})` : ''}
                    </strong>
                    {content(field.content)}
                  </div>
                ))
              ) : (
                <p>No incompatible field content.</p>
              )}
            </section>
          </div>
          <p className={styles.dialogNotice}>
            State{' '}
            <strong>
              {preview.stateMapping.fromState.name} →{' '}
              {preview.stateMapping.toState.name}
            </strong>
            . The work item uses the destination Team templates.
          </p>
        </>
      )}
    </WorkItemActionForm>
  );
}
