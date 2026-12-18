'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { input } from 'zod';
import {
  APPROVED_STORY_POINTS,
  BUG_SEVERITIES,
} from '@/domain/work-items/constants';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import type { UpdateWorkItemSchema } from '@/domain/work-items/schemas';
import { normalizeTagName } from '@/domain/work-items/tags';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { RegistryMenu } from '../registry/RegistryMenu';
import { WorkItemSelect, type PickerOption } from '../registry/WorkItemPickers';
import { HistoryTimeline } from './HistoryTimeline';
import { WorkItemContent } from './WorkItemContent';
import {
  InlineEntry,
  WorkItemTabs,
  type WorkItemWrite,
} from './WorkItemFields';
import { available, SprintPicker, WorkItemPlanning } from './WorkItemPlanning';
import styles from './work-items.module.css';

export type WorkItemPatch = input<typeof UpdateWorkItemSchema>;
export type Action = 'move' | 'change-type' | 'duplicate' | 'remove' | 'delete';
const actions = [
  ['duplicate', 'Duplicate'],
  ['change-type', 'Change type'],
  ['move', 'Move to team'],
  ['follow', 'Follow'],
  ['remove', 'Remove'],
  ['delete', 'Delete'],
] as const;
const sections = [
  { id: 'details', label: 'Details' },
  { id: 'history', label: 'History' },
] as const;
const severityOptions = Object.entries(BUG_SEVERITIES).map(
  ([id, severity]) => ({
    id,
    name: `${id.toUpperCase()} · ${severity.label}`,
    color: severity.color,
    sublabel: severity.description,
  }),
);
const noSeverity = { id: '', name: 'Not set' };

function CommitmentIcon({ stretch = false }: { stretch?: boolean }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <path
        d="M12 2.5 20.2 7.25v9.5L12 21.5l-8.2-4.75v-9.5Z"
        fill={stretch ? '#F2C230' : '#3E9A5B'}
      />
      <path
        d={
          stretch
            ? 'M7.2 13.4C8.6 10.6 10.4 10.6 12 12s3.4 1.4 4.8-1.4'
            : 'm8 12.2 2.8 2.8 5.4-5.4'
        }
        fill="none"
        stroke={stretch ? '#1A1B22' : '#FFFFFF'}
        strokeWidth="2.4"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

function StatusStrip({
  detail,
  patch,
  transition,
  busy,
  onAction,
  draft,
}: {
  detail: WorkItemDetail;
  patch: (value: WorkItemPatch) => Promise<boolean>;
  transition: (
    action: 'close' | 'reopen' | 'restore',
    stateId?: string,
  ) => Promise<boolean>;
  busy: boolean;
  onAction?: (action: Action) => void;
  draft: boolean;
}) {
  const closed = detail.state?.slug === 'closed';
  const states = detail.workflow.states.map(({ id, name, color, slug }) => ({
    id,
    name,
    color,
    dot: true,
    disabled: detail.isRemoved && slug === 'closed',
  }));
  function selectState(id: string) {
    if (!id || id === detail.state?.id) return;
    if (id === 'removed') {
      if (!detail.isRemoved) onAction?.('remove');
      return;
    }
    if (detail.isRemoved) {
      void transition('restore', id);
      return;
    }
    if (
      detail.workflow.states.find((state) => state.id === id)?.slug === 'closed'
    ) {
      void transition('close');
      return;
    }
    void patch({ stateId: id });
  }
  return (
    <div className={styles.statusStrip}>
      {draft && (
        <div className={styles.flags}>
          <span>State</span>
          <span>{detail.state?.name}</span>
        </div>
      )}
      {!draft && (
        <WorkItemSelect
          label="State"
          variant="header"
          options={[
            ...states,
            {
              id: 'removed',
              name: 'Removed',
              color: '#8A847C',
              dot: true,
              disabled: !onAction && !detail.isRemoved,
            },
          ]}
          value={detail.isRemoved ? 'removed' : (detail.state?.id ?? '')}
          disabled={busy}
          onChange={selectState}
        />
      )}
      {detail.layout === 'bug' && (
        <WorkItemSelect
          label="Severity"
          visualLabel={<GlossaryTerm termId="severity">Severity</GlossaryTerm>}
          variant="header"
          value={detail.bugSeverity ?? ''}
          disabled={busy}
          options={[noSeverity, ...severityOptions]}
          onChange={(id) =>
            void patch({
              bug: {
                severity:
                  (severityOptions.find((option) => option.id === id)?.id as
                    keyof typeof BUG_SEVERITIES | undefined) ?? null,
              },
            })
          }
        />
      )}
      <WorkItemSelect
        label="Owner"
        variant="header"
        value={detail.ownerId ?? ''}
        disabled={busy}
        options={[
          { id: '', name: 'Unassigned' },
          ...available(detail.pickerOptions.members, detail.ownerId).map(
            (member) => ({
              ...member,
              name: member.isTransferred
                ? `${member.name} (Transferred)`
                : member.name,
              color: member.avatarColor,
              disabled: member.disabled || member.isTransferred,
            }),
          ),
        ]}
        onChange={(id) => {
          if (id !== (detail.ownerId ?? ''))
            void patch({ ownerId: id || null });
        }}
      />
      <WorkItemSelect
        label="Size"
        visualLabel={<GlossaryTerm termId="story-point">Size</GlossaryTerm>}
        variant="header"
        value={detail.sizeSp?.toString() ?? ''}
        disabled={busy}
        options={[
          { id: '', name: 'Not sized' },
          ...APPROVED_STORY_POINTS.map((size) => ({
            id: String(size),
            name: `${size} SP`,
          })),
        ]}
        onChange={(id) =>
          void patch({
            sizeSp:
              APPROVED_STORY_POINTS.find((size) => String(size) === id) ?? null,
          })
        }
      />
      <SprintPicker
        detail={detail}
        patch={patch}
        busy={busy}
        variant="header"
      />
      <WorkItemSelect
        label="Commitment"
        variant="header"
        value={detail.commitmentType}
        disabled={busy}
        options={[
          ...(detail.commitmentType === 'unplanned'
            ? [{ id: 'unplanned', name: 'Unplanned', disabled: true }]
            : []),
          { id: 'committed', name: 'Committed', icon: <CommitmentIcon /> },
          { id: 'stretch', name: 'Stretch', icon: <CommitmentIcon stretch /> },
        ]}
        onChange={(id) => {
          if (id === 'committed' || id === 'stretch')
            void patch({
              commitmentType: id,
              ...(id === 'committed' ? { stretchReason: null } : {}),
            });
        }}
      />
      {!draft && (
        <div className={styles.flags}>
          <span>Flags</span>
          <span>
            {!closed && !detail.isRemoved && detail.isBlocked ? (
              <>
                <KumikoIcon size={15} name="flag-blocked" />
                Blocked
              </>
            ) : (
              'None'
            )}
          </span>
        </div>
      )}
    </div>
  );
}

function TagStrip({
  detail,
  write,
  busy,
}: {
  detail: WorkItemDetail;
  write: WorkItemWrite;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  async function attach() {
    if (await write('POST', '/tags', { name })) {
      setOpen(false);
      setName('');
    }
  }
  const normalized = normalizeTagName(name);

  return (
    <div className={styles.tags}>
      <span>Tags:</span>
      {detail.tags.map((tag) => (
        <span className={styles.tag} key={tag.id}>
          {tag.name}
          <button
            type="button"
            aria-label={`Remove tag ${tag.name}`}
            disabled={busy}
            onClick={() => void write('DELETE', `/tags/${tag.id}`)}
          >
            <KumikoIcon name="close" size={12} />
          </button>
        </span>
      ))}
      {open ? (
        <form
          className={styles.tagEntry}
          onSubmit={(event) => {
            event.preventDefault();
            if (normalized && !busy) void attach();
          }}
        >
          <input
            autoFocus
            aria-label="Tag name"
            value={name}
            readOnly={busy}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            }}
          />
          <button
            type="submit"
            aria-label="Add tag"
            disabled={!normalized || busy}
          >
            <KumikoIcon name="check" size={15} />
          </button>
          <button
            type="button"
            aria-label="Cancel tag"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            <KumikoIcon name="close" size={15} />
          </button>
        </form>
      ) : (
        <button
          type="button"
          className={styles.addTag}
          disabled={busy}
          onClick={() => {
            setName('');
            setOpen(true);
          }}
        >
          <KumikoIcon name="add" size={12} />
          Tag
        </button>
      )}
    </div>
  );
}

export function WorkItemDetailView({
  detail,
  patch,
  write,
  transition,
  busy,
  error,
  mode,
  close,
  onAction,
  draft,
}: {
  detail: WorkItemDetail;
  patch: (value: WorkItemPatch) => Promise<boolean>;
  write: WorkItemWrite;
  transition: (
    action: 'close' | 'reopen' | 'restore',
    stateId?: string,
  ) => Promise<boolean>;
  busy: boolean;
  error?: string;
  mode: 'page' | 'modal';
  close?: () => void;
  onAction?: (action: Action) => void;
  draft?: { teams: readonly PickerOption[]; selectTeam: (id: string) => void };
}) {
  const { setTeamId, setSelection } = useOrganizationContext();
  const [tab, selectTab] = useState<'details' | 'history'>('details');
  const [titleEditing, editTitle] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    error?: boolean;
  }>();
  const closed = detail.state?.slug === 'closed';
  const fieldsDisabled = busy || closed;
  const path = `/work-items/${detail.id}`;
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(undefined), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(path, location.origin).href);
      setFeedback({ message: 'Link copied.' });
    } catch {
      setFeedback({ message: 'Could not copy the link.', error: true });
    }
  }
  const body = (
    <div key={closed ? 'closed' : 'editable'} className={styles.body}>
      <WorkItemContent
        detail={detail}
        patch={patch}
        write={write}
        busy={fieldsDisabled}
        draft={Boolean(draft)}
      />
      <WorkItemPlanning
        detail={detail}
        patch={patch}
        busy={fieldsDisabled}
        draft={draft}
      />
    </div>
  );

  return (
    <article
      className={styles.card}
      data-mode={mode}
      data-draft={draft ? 'true' : undefined}
    >
      <header className={styles.header}>
        <div className={styles.headingRow}>
          <div
            className={styles.titleBlock}
            style={{ borderColor: detail.categoryColor }}
          >
            <div className={styles.key}>
              <span>{draft ? 'New work item' : detail.workItemKey}</span>
              {detail.layout === 'bug' && (
                <GlossaryTerm termId="bug">Bug</GlossaryTerm>
              )}
              {detail.layout === 'light_story' && (
                <GlossaryTerm termId="story">Story</GlossaryTerm>
              )}
            </div>
            {draft ? (
              <input
                className={styles.draftTitle}
                aria-label="Title"
                placeholder="Title"
                autoFocus
                value={detail.title}
                readOnly={busy}
                onChange={(event) => void patch({ title: event.target.value })}
              />
            ) : closed ? (
              <h1>{detail.title}</h1>
            ) : titleEditing ? (
              <InlineEntry
                label="Title"
                initial={detail.title}
                submitLabel="Save"
                cancel={() => editTitle(false)}
                busy={busy}
                save={(title) => patch({ title })}
              />
            ) : (
              <h1 aria-label={detail.title || 'Untitled work item'}>
                <button
                  type="button"
                  aria-label={`Edit title: ${detail.title || 'Untitled work item'}`}
                  disabled={busy}
                  onClick={() => editTitle(true)}
                >
                  {detail.title || 'Untitled work item'}{' '}
                  <KumikoIcon name="edit" size={15} />
                </button>
              </h1>
            )}
          </div>
          {!draft && (
            <div className={styles.actions}>
              {!detail.isRemoved && (
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => {
                    if (closed) editTitle(false);
                    void transition(closed ? 'reopen' : 'close');
                  }}
                >
                  <KumikoIcon
                    name={closed ? 'refresh' : 'close-item'}
                    size={18}
                  />
                  {closed ? 'Reopen' : detail.closeActionLabel}
                </button>
              )}
              {mode === 'page' && (
                <>
                  <Link
                    href="/backlog"
                    className={styles.iconButton}
                    aria-label="Team backlog"
                    data-tip="Team backlog"
                    onNavigate={() => {
                      if (
                        !detail.piId ||
                        !setSelection({
                          teamId: detail.teamId,
                          piId: detail.piId,
                        })
                      )
                        setTeamId(detail.teamId);
                    }}
                  >
                    <KumikoIcon name="backlog" size={20} />
                  </Link>
                  <button
                    type="button"
                    disabled
                    className={styles.iconButton}
                    aria-label="Sprint board"
                    data-tip="Sprint board"
                  >
                    <KumikoIcon name="iteration" size={20} />
                  </button>
                </>
              )}
              {mode === 'modal' && (
                <Link
                  className={styles.iconButton}
                  href={path}
                  onClick={close}
                  aria-label="Open as page"
                  data-tip="Open as page"
                >
                  <KumikoIcon name="expand" size={20} />
                </Link>
              )}
              <button
                type="button"
                className={styles.iconButton}
                aria-label="Copy link"
                data-tip="Copy link"
                onClick={() => void copyLink()}
              >
                <KumikoIcon name="copy-link" size={20} />
              </button>
              <RegistryMenu
                label="Work item actions"
                className={styles.detailMenu}
                disabled={busy}
              >
                {(dismiss) =>
                  actions.map(([action, label]) => {
                    if (action === 'follow')
                      return (
                        <button key={action} type="button" disabled>
                          {label}
                        </button>
                      );
                    const reason =
                      action === 'delete' && !detail.canDelete
                        ? detail.deleteBlockedReason
                        : closed &&
                            (action === 'move' ||
                              action === 'change-type' ||
                              action === 'remove')
                          ? 'Reopen the work item first.'
                          : detail.isRemoved &&
                              (action === 'remove' || action === 'change-type')
                            ? 'Restore the work item first.'
                            : !onAction
                              ? 'Available in the next work item phase.'
                              : null;
                    return (
                      <button
                        type="button"
                        key={action}
                        data-separator={action === 'remove' || undefined}
                        data-danger={action === 'delete' || undefined}
                        aria-disabled={Boolean(reason)}
                        onClick={() => {
                          if (!reason) {
                            dismiss();
                            onAction?.(action);
                          }
                        }}
                      >
                        <span>{label}</span>
                        {reason && <small>{reason}</small>}
                      </button>
                    );
                  })
                }
              </RegistryMenu>
              {close && (
                <button
                  type="button"
                  className={`${styles.iconButton} ${styles.modalClose}`}
                  aria-label="Close work item"
                  data-tip="Close"
                  onClick={close}
                >
                  <KumikoIcon name="close" size={20} />
                </button>
              )}
            </div>
          )}
        </div>
        <StatusStrip
          detail={detail}
          patch={patch}
          transition={transition}
          busy={fieldsDisabled}
          onAction={onAction}
          draft={Boolean(draft)}
        />
        <TagStrip
          key={closed ? 'closed' : 'editable'}
          detail={detail}
          write={write}
          busy={fieldsDisabled}
        />
        {detail.isRemoved && (
          <div className={styles.removed}>
            <GlossaryTerm termId="removed">Removed</GlossaryTerm>
            {detail.removedReason && <> · {detail.removedReason}</>}
            {detail.removedNote && <p>{detail.removedNote}</p>}
          </div>
        )}
        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}
      </header>
      {feedback && (
        <div role="status" className={styles.workItemToast}>
          <KumikoIcon name={feedback.error ? 'warning' : 'check'} size={16} />
          {feedback.message}
        </div>
      )}
      {draft ? (
        body
      ) : (
        <WorkItemTabs
          label="Work item view"
          tabs={sections}
          value={tab}
          select={selectTab}
        >
          {tab === 'details' ? (
            body
          ) : (
            <div className={styles.history}>
              {detail.relatedSourceItem && (
                <Link
                  className={styles.accent}
                  href={`/work-items/${detail.relatedSourceItem.id}`}
                  onClick={close}
                >
                  Related work item · {detail.relatedSourceItem.workItemKey} ·{' '}
                  {detail.relatedSourceItem.title}
                </Link>
              )}
              <HistoryTimeline history={detail.history} />
            </div>
          )}
        </WorkItemTabs>
      )}
    </article>
  );
}
