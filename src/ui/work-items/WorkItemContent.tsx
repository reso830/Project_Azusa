'use client';

import { useState, type ReactNode } from 'react';
import {
  BUG_ENVIRONMENTS,
  BUG_ROOT_CAUSE_TYPES,
} from '@/domain/work-items/constants';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { WorkItemSelect } from '../registry/WorkItemPickers';
import { ChecklistTabs } from './ChecklistTabs';
import { DiscussionPanel } from './DiscussionPanel';
import { ReproStepsEditor } from './ReproStepsEditor';
import type { WorkItemPatch } from './WorkItemDetailView';
import { EditButton, InlineEntry, type WorkItemWrite } from './WorkItemFields';
import styles from './work-items.module.css';

export function EditableText({
  label,
  title,
  value,
  save,
  busy,
  accent,
  heading = 'h2',
  draft = false,
}: {
  label: string;
  title?: ReactNode;
  value: string | null | undefined;
  save: (value: string) => Promise<boolean>;
  busy: boolean;
  accent?: 'green' | 'red' | 'purple';
  heading?: 'h2' | 'h3';
  draft?: boolean;
}) {
  const [editing, edit] = useState(false);
  const Heading = heading;
  return (
    <section data-accent={accent} className={styles.textSection}>
      <header className={styles.sectionHeading}>
        <Heading>{title ?? label}</Heading>
        {!editing && !draft && (
          <EditButton label={label} edit={() => edit(true)} disabled={busy} />
        )}
      </header>
      {draft ? (
        <textarea
          className={styles.draftText}
          aria-label={label}
          rows={3}
          readOnly={busy}
          value={value ?? ''}
          onChange={(event) => void save(event.target.value)}
        />
      ) : editing ? (
        <InlineEntry
          label={label}
          initial={value ?? ''}
          submitLabel="Done"
          cancel={() => edit(false)}
          save={save}
          busy={busy}
          multiline
          allowBlank
        />
      ) : (
        <p className={value ? styles.copy : styles.muted}>{value || '—'}</p>
      )}
    </section>
  );
}

function UserStory({
  detail,
  patch,
  busy,
  draft,
}: {
  detail: WorkItemDetail;
  patch: (body: WorkItemPatch) => Promise<boolean>;
  busy: boolean;
  draft: boolean;
}) {
  const [editing, edit] = useState(false);
  const fields = [
    ['asA', 'As a'],
    ['iWant', 'I want to'],
    ['soThat', 'So that'],
  ] as const;
  const story = detail.userStory;
  if (draft)
    return (
      <section>
        <h2>User story</h2>
        <div className={styles.draftFields}>
          {fields.map(([key, name]) => (
            <label key={key}>
              {name}
              <input
                value={story?.[key] ?? ''}
                readOnly={busy}
                onChange={(event) =>
                  void patch({ userStory: { [key]: event.target.value } })
                }
              />
            </label>
          ))}
        </div>
      </section>
    );
  return (
    <section>
      <header className={styles.sectionHeading}>
        <h2>
          User <GlossaryTerm termId="story">story</GlossaryTerm>
        </h2>
        {!editing && (
          <EditButton
            label="user story"
            edit={() => edit(true)}
            disabled={busy}
          />
        )}
      </header>
      {editing ? (
        <form
          className={styles.editForm}
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            if (
              !busy &&
              (await patch({
                userStory: {
                  asA: String(form.get('asA')).trim() || null,
                  iWant: String(form.get('iWant')).trim() || null,
                  soThat: String(form.get('soThat')).trim() || null,
                },
              }))
            )
              edit(false);
          }}
        >
          {fields.map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                name={key}
                defaultValue={story?.[key] ?? ''}
                readOnly={busy}
                autoFocus={key === 'asA'}
              />
            </label>
          ))}
          <div>
            <button
              type="button"
              className={styles.quiet}
              disabled={busy}
              onClick={() => edit(false)}
            >
              Cancel
            </button>{' '}
            <button type="submit" className={styles.primary} disabled={busy}>
              Done
            </button>
          </div>
        </form>
      ) : (
        <div className={styles.story}>
          {fields.map(([key, label]) => (
            <div key={key}>
              {label} <strong>{story?.[key] || '—'}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const environmentNames = {
  production: 'Production',
  staging: 'Staging',
  qa: 'QA',
  development: 'Development',
};
function BugEnvironment({
  detail,
  patch,
  busy,
  draft,
}: {
  detail: WorkItemDetail;
  patch: (body: WorkItemPatch) => Promise<boolean>;
  busy: boolean;
  draft: boolean;
}) {
  const [editing, edit] = useState(false);
  const [environment, setEnvironment] = useState('');
  const bug = detail.bug;
  if (draft)
    return (
      <section>
        <h2>Environment</h2>
        <div className={styles.draftFields}>
          <WorkItemSelect
            label="Environment"
            variant="field"
            value={bug?.environment ?? ''}
            disabled={busy}
            options={[
              { id: '', name: 'Pick one' },
              ...BUG_ENVIRONMENTS.map((id) => ({
                id,
                name: environmentNames[id],
              })),
            ]}
            onChange={(id) =>
              void patch({
                bug: {
                  environment:
                    BUG_ENVIRONMENTS.find((value) => value === id) ?? null,
                },
              })
            }
          />
          <label>
            Version
            <input
              value={bug?.version ?? ''}
              readOnly={busy}
              onChange={(event) =>
                void patch({ bug: { version: event.target.value } })
              }
            />
          </label>
          <label>
            Device / OS
            <input
              value={bug?.deviceOs ?? ''}
              readOnly={busy}
              onChange={(event) =>
                void patch({ bug: { deviceOs: event.target.value } })
              }
            />
          </label>
        </div>
      </section>
    );
  return (
    <section>
      <header className={styles.sectionHeading}>
        <h2>Environment</h2>
        {!editing && (
          <EditButton
            label="environment"
            disabled={busy}
            edit={() => {
              setEnvironment(bug?.environment ?? '');
              edit(true);
            }}
          />
        )}
      </header>
      {editing ? (
        <form
          className={styles.editForm}
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            if (
              !busy &&
              (await patch({
                bug: {
                  environment:
                    BUG_ENVIRONMENTS.find((value) => value === environment) ??
                    null,
                  version: String(form.get('version')).trim() || null,
                  deviceOs: String(form.get('deviceOs')).trim() || null,
                },
              }))
            )
              edit(false);
          }}
        >
          <WorkItemSelect
            variant="field"
            label="Environment"
            disabled={busy}
            value={environment}
            onChange={setEnvironment}
            options={[
              { id: '', name: 'None' },
              ...BUG_ENVIRONMENTS.map((id) => ({
                id,
                name: environmentNames[id],
              })),
            ]}
          />
          <label>
            Version
            <input
              name="version"
              defaultValue={bug?.version ?? ''}
              readOnly={busy}
            />
          </label>
          <label>
            Device / OS
            <input
              name="deviceOs"
              defaultValue={bug?.deviceOs ?? ''}
              readOnly={busy}
            />
          </label>
          <div>
            <button
              type="button"
              className={styles.quiet}
              disabled={busy}
              onClick={() => edit(false)}
            >
              Cancel
            </button>{' '}
            <button type="submit" className={styles.primary} disabled={busy}>
              Done
            </button>
          </div>
        </form>
      ) : (
        <dl className={styles.environment}>
          <div>
            <dt>Environment</dt>
            <dd>
              {bug?.environment ? environmentNames[bug.environment] : '—'}
            </dd>
          </div>
          <div>
            <dt>Version</dt>
            <dd>{bug?.version || '—'}</dd>
          </div>
          <div>
            <dt>Device / OS</dt>
            <dd>{bug?.deviceOs || '—'}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

function RootCause({
  detail,
  patch,
  busy,
}: {
  detail: WorkItemDetail;
  patch: (body: WorkItemPatch) => Promise<boolean>;
  busy: boolean;
}) {
  const [editing, edit] = useState(false);
  const bug = detail.bug;
  const causes = Object.entries(BUG_ROOT_CAUSE_TYPES).map(([id, name]) => ({
    id,
    name,
  }));
  return (
    <section className={styles.textSection} data-accent="purple">
      <header className={styles.sectionHeading}>
        <h2>
          <GlossaryTerm termId="root-cause">Root cause</GlossaryTerm>
        </h2>
        {!editing && (
          <EditButton
            label="root cause"
            disabled={busy}
            edit={() => edit(true)}
          />
        )}
      </header>
      <div className={styles.environment}>
        <WorkItemSelect
          label="Type"
          variant="field"
          disabled={busy}
          value={bug?.rootCauseType ?? ''}
          options={[{ id: '', name: 'Not identified yet' }, ...causes]}
          onChange={(id) =>
            void patch({
              bug: {
                rootCauseType:
                  (causes.find((option) => option.id === id)?.id as
                    keyof typeof BUG_ROOT_CAUSE_TYPES | undefined) ?? null,
              },
            })
          }
        />
        <div>
          <span>Cause</span>
          {editing ? (
            <InlineEntry
              label="Cause"
              initial={bug?.rootCause ?? ''}
              submitLabel="Done"
              cancel={() => edit(false)}
              save={(rootCause) =>
                patch({ bug: { rootCause: rootCause || null } })
              }
              busy={busy}
              multiline
              allowBlank
            />
          ) : (
            <p className={styles.copy}>{bug?.rootCause || '—'}</p>
          )}
        </div>
      </div>
    </section>
  );
}

export function WorkItemContent({
  detail,
  patch,
  write,
  busy,
  draft,
}: {
  detail: WorkItemDetail;
  patch: (body: WorkItemPatch) => Promise<boolean>;
  write: WorkItemWrite;
  busy: boolean;
  draft: boolean;
}) {
  return (
    <div className={styles.column}>
      {detail.layout === 'full_story' && (
        <UserStory detail={detail} patch={patch} busy={busy} draft={draft} />
      )}
      {detail.layout === 'bug' && (
        <>
          <BugEnvironment
            detail={detail}
            patch={patch}
            busy={busy}
            draft={draft}
          />
          <ReproStepsEditor
            reproSteps={detail.reproSteps}
            write={write}
            busy={busy}
          />
          <div className={styles.results}>
            <EditableText
              label="Expected result"
              value={detail.bug?.expectedResult}
              save={(expectedResult) =>
                patch({ bug: { expectedResult: expectedResult || null } })
              }
              busy={busy}
              accent="green"
              draft={draft}
            />
            <EditableText
              label="Actual result"
              value={detail.bug?.actualResult}
              save={(actualResult) =>
                patch({ bug: { actualResult: actualResult || null } })
              }
              busy={busy}
              accent="red"
              draft={draft}
            />
          </div>
          <RootCause detail={detail} patch={patch} busy={busy} />
        </>
      )}
      <EditableText
        label="Description"
        value={detail.description}
        save={(description) => patch({ description })}
        busy={busy}
        draft={draft}
      />
      <ChecklistTabs
        key={detail.layout}
        layout={detail.layout}
        checklists={detail.checklists}
        write={write}
        busy={busy}
        draft={draft}
      />
      {!draft && (
        <>
          <section>
            <h2>Tasks</h2>
            <p className={styles.muted}>Task tracking is unavailable.</p>
          </section>
          <DiscussionPanel
            comments={detail.comments}
            write={write}
            busy={busy}
          />
        </>
      )}
    </div>
  );
}
