'use client';

import { useId, useRef, useState } from 'react';
import type { TagSummary } from '@/domain/work-items/read-models';
import { normalizeTagName } from '@/domain/work-items/tags';
import { KumikoIcon } from '../icons/KumikoIcon';
import {
  closeActionDisclosure,
  RowsState,
  useDismissActionDisclosure,
} from '../organization/controls';
import organization from '../organization/organization.module.css';
import { SettingsHeading } from './SettingsShell';
import {
  WorkItemSettingsDialog,
  useWorkItemSettings,
} from './WorkItemSettingsControls';
import detail from './settings-detail.module.css';
import styles from './settings.module.css';

const endpoint = '/api/tags';
type TagEditor =
  | { action: 'new' }
  | { action: 'rename' | 'merge' | 'delete'; tag: TagSummary };

function itemCount(count: number) {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

export function TagsSection() {
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<TagEditor>();
  const [name, setName] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const settings = useWorkItemSettings<TagSummary[]>(endpoint);
  const tags = settings.data ?? [];
  const results = tags
    .filter((tag) => tag.name.includes(query.trim().toLowerCase()))
    .sort((left, right) => right.itemCount - left.itemCount);
  const preview = normalizeTagName(name);
  const targets =
    editor?.action === 'merge'
      ? tags.filter(({ id }) => id !== editor.tag.id)
      : [];

  function open(next: TagEditor) {
    settings.clearError();
    setName(next.action === 'rename' ? next.tag.name : '');
    setEditor(next);
  }

  async function submit(data: FormData) {
    if (!editor) return false;
    switch (editor.action) {
      case 'new':
        return settings.write('Tag created.', endpoint, 'POST', { name });
      case 'rename':
        return settings.write(
          'Tag renamed.',
          `${endpoint}/${editor.tag.id}`,
          'PATCH',
          { name },
        );
      case 'merge':
        return settings.write(
          'Tags merged.',
          `${endpoint}/${editor.tag.id}/merge`,
          'POST',
          { targetTagId: String(data.get('targetTagId') ?? '') },
        );
      case 'delete':
        return settings.write(
          'Tag deleted.',
          `${endpoint}/${editor.tag.id}`,
          'DELETE',
        );
    }
  }

  return (
    <>
      <SettingsHeading title="Tags">
        One tag list for the whole app, so the same tag filters and reports
        across every ART and team.
        <br />
        Renaming updates every item. Merging moves the items onto the other tag
        and removes this one. A tag can only be deleted once nothing uses it.
      </SettingsHeading>
      <div className={styles.toolbar}>
        <label className={detail.tagSearch}>
          <KumikoIcon name="search" size={16} />
          <input
            ref={search}
            type="search"
            aria-label="Find a tag"
            placeholder="Find a tag"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button
          type="button"
          className={detail.newTag}
          aria-disabled={settings.pending || !settings.data}
          onClick={() => {
            if (!settings.pending && settings.data) open({ action: 'new' });
          }}
        >
          <KumikoIcon name="add" size={14} />
          Tag
        </button>
      </div>
      <RowsState data={settings.loadState} />
      {settings.data && (
        <table className={detail.tagTable} aria-label="App tags">
          <thead>
            <tr>
              <th scope="col">Tag</th>
              <th scope="col">Items</th>
              <th scope="col">
                <span className={organization.visuallyHidden}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {results.map((tag) => (
              <tr key={tag.id}>
                <th scope="row">
                  <span className={detail.tagPill}>{tag.name}</span>
                </th>
                <td>
                  {tag.itemCount ? (
                    itemCount(tag.itemCount)
                  ) : (
                    <span className={detail.unusedTag}>Unused</span>
                  )}
                </td>
                <td>
                  <TagActions
                    tag={tag}
                    canMerge={tags.length > 1}
                    disabled={settings.pending}
                    open={open}
                  />
                </td>
              </tr>
            ))}
            {!results.length && (
              <tr>
                <td className={detail.unusedTag} colSpan={3}>
                  {query.trim() ? 'No tags match your search.' : 'No tags yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {editor && (
        <WorkItemSettingsDialog
          title={
            editor.action === 'new'
              ? 'New tag'
              : editor.action === 'rename'
                ? 'Rename tag'
                : editor.action === 'merge'
                  ? `Merge ${editor.tag.name} into another tag`
                  : `Delete ${editor.tag.name}?`
          }
          submitLabel={
            editor.action === 'new'
              ? 'Create tag'
              : editor.action === 'rename'
                ? 'Rename'
                : editor.action === 'merge'
                  ? 'Merge'
                  : 'Delete tag'
          }
          danger={editor.action === 'merge' || editor.action === 'delete'}
          busy={settings.busy}
          disabled={
            editor.action === 'new' || editor.action === 'rename'
              ? !preview
              : editor.action === 'merge' && !targets.length
          }
          error={settings.error}
          close={() => {
            settings.clearError();
            setEditor(undefined);
          }}
          submit={async (data) => {
            const saved = await submit(data);
            if (saved && editor.action !== 'new')
              requestAnimationFrame(() => search.current?.focus());
            return saved;
          }}
        >
          {(editor.action === 'new' || editor.action === 'rename') && (
            <>
              <label className={organization.field}>
                Name
                <input
                  name="name"
                  aria-describedby="tag-name-preview"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    settings.clearError();
                  }}
                  required
                />
              </label>
              <div
                id="tag-name-preview"
                className={detail.tagPreview}
                aria-live="polite"
              >
                {preview ? (
                  <>
                    Saved as <span className={detail.tagPill}>{preview}</span>
                  </>
                ) : (
                  name.trim() &&
                  'Use up to 48 lowercase letters, numbers or single hyphens after normalization.'
                )}
              </div>
            </>
          )}
          {editor.action === 'merge' && (
            <>
              <label className={organization.field}>
                Merge into
                <span className={organization.picker}>
                  <select name="targetTagId" defaultValue="" required>
                    <option value="" disabled>
                      Choose a tag
                    </option>
                    {targets.map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.name}
                      </option>
                    ))}
                  </select>
                  <KumikoIcon name="chevron" size={14} />
                </span>
              </label>
              <p
                className={`${organization.dialogNote} ${detail.tagMergeNote}`}
              >
                <KumikoIcon name="info" size={16} />
                <span>
                  {itemCount(editor.tag.itemCount)} will move to the tag you
                  pick. The merge removes {editor.tag.name}.
                </span>
              </p>
            </>
          )}
          {editor.action === 'delete' && (
            <p>
              No items use {editor.tag.name}. Deleting it will remove it from
              the tag list.
            </p>
          )}
        </WorkItemSettingsDialog>
      )}
      {settings.feedback}
    </>
  );
}

function TagActions({
  tag,
  disabled,
  canMerge,
  open,
}: {
  tag: TagSummary;
  disabled: boolean;
  canMerge: boolean;
  open: (editor: TagEditor) => void;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const explanation = useId();
  useDismissActionDisclosure(disclosure);

  function choose(action: 'rename' | 'merge' | 'delete') {
    closeActionDisclosure(disclosure.current);
    open({ action, tag });
  }

  return (
    <details ref={disclosure} className={detail.settingsDisclosure}>
      <summary
        className={detail.iconAction}
        aria-label={`Actions for ${tag.name}`}
        aria-disabled={disabled}
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
      >
        <KumikoIcon name="more" size={16} />
      </summary>
      <div className={detail.settingsActions}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => choose('rename')}
        >
          Rename
        </button>
        <button
          type="button"
          disabled={disabled || !canMerge}
          onClick={() => choose('merge')}
        >
          Merge into another tag
        </button>
        <button
          type="button"
          className={detail.deleteAction}
          disabled={disabled || tag.itemCount > 0}
          aria-describedby={tag.itemCount ? explanation : undefined}
          onClick={() => choose('delete')}
        >
          Delete
        </button>
        {tag.itemCount > 0 && (
          <p id={explanation}>
            Used by {itemCount(tag.itemCount)}. Remove it from those items
            before deleting.
          </p>
        )}
      </div>
    </details>
  );
}
