'use client';

import Link from 'next/link';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { TeamTemplatesView } from '@/domain/work-items/read-models';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import {
  closeActionDisclosure,
  RowsState,
  useDismissActionDisclosure,
  useRows,
  type RecordState,
} from '../organization/controls';
import organization from '../organization/organization.module.css';
import { ContextPicker } from '../shell/HeaderContextSelector';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { SettingsHeading } from './SettingsShell';
import {
  WorkItemSettingsDialog,
  useWorkItemSettings,
} from './WorkItemSettingsControls';
import detail from './settings-detail.module.css';
import styles from './settings.module.css';

type Team = RecordState & { trainId: string };
type Layout = keyof TeamTemplatesView['templates'];
type Kind = 'dor' | 'dod';
type Item = TeamTemplatesView['templates']['full_story']['dor'][number];
type Edit =
  | { action: 'add'; kind: Kind }
  | { action: 'edit' | 'delete'; kind: Kind; item: Item };

const endpoint = '/api/settings/work-item-templates';
const layouts = [
  { id: 'full_story', label: 'Full story' },
  { id: 'light_story', label: 'Light story' },
  { id: 'bug', label: 'Bug' },
] as const;
const headings = { dor: 'Definition of Ready', dod: 'Definition of Done' };
const termIds = { dor: 'definition-of-ready', dod: 'definition-of-done' };
const notes = {
  full_story:
    'Feature development stories. Write acceptance criteria for each story.',
  light_story:
    'Enabler, Estimation and Tech debt stories. Write acceptance criteria for each story.',
  bug: 'For bugs, the expected result serves as the acceptance criterion.',
};

export function WorkItemTemplatesSection() {
  const { selected } = useOrganizationContext();
  const [teamId, selectTeam] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [layout, setLayout] = useState<Layout>('full_story');
  const arts = useRows<RecordState>('trains?includeArchived=true', 0);
  const teams = useRows<Team>('teams?includeArchived=true', 0);
  const team =
    teams.rows.find(({ id }) => id === (teamId || selected.team?.id)) ??
    teams.rows[0];
  const art = arts.rows.find(({ id }) => id === team?.trainId);

  return (
    <>
      <SettingsHeading title="Work item templates">
        Default Definition of Ready and Done items copied into each new work
        item. People can still add items on the item itself.
      </SettingsHeading>
      {team && art && (
        <div className={detail.teamScope}>
          <strong>{art.name}</strong>
          <KumikoIcon
            name="chevron"
            size={12}
            className={detail.breadcrumbChevron}
          />
          <ContextPicker
            className={detail.teamPicker}
            kind="team"
            name={team.name}
            selectedId={team.id}
            groups={arts.rows.flatMap(({ id, name }) => {
              const choices = teams.rows
                .filter(({ trainId }) => trainId === id)
                .map(({ id, name, recordStatus }) => ({
                  id,
                  name:
                    recordStatus === 'archived' ? `${name} (archived)` : name,
                }));
              return choices.length ? [{ label: name, choices }] : [];
            })}
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            select={selectTeam}
          />
        </div>
      )}
      <RowsState data={arts} />
      <RowsState
        data={teams}
        empty={
          !team && (
            <>
              Create a Team in{' '}
              <Link href="/settings/organization/arts-and-teams">
                ARTs and teams
              </Link>{' '}
              to configure its templates.
            </>
          )
        }
      />
      {team && art && (
        <TeamTemplates
          key={team.id}
          teamId={team.id}
          archived={
            team.recordStatus === 'archived' || art.recordStatus === 'archived'
          }
          layout={layout}
          setLayout={setLayout}
        />
      )}
    </>
  );
}

function TeamTemplates({
  teamId,
  archived,
  layout,
  setLayout,
}: {
  teamId: string;
  archived: boolean;
  layout: Layout;
  setLayout: (layout: Layout) => void;
}) {
  const tabsId = useId();
  const [editor, setEditor] = useState<Edit>();
  const settings = useWorkItemSettings<TeamTemplatesView>(
    `${endpoint}?teamId=${encodeURIComponent(teamId)}`,
  );
  const template = settings.data?.templates[layout];
  const disabled = settings.pending || archived;

  function open(next: Edit) {
    settings.clearError();
    setEditor(next);
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const offsets = { ArrowLeft: -1, ArrowRight: 1 };
    let next: number;
    switch (event.key) {
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = layouts.length - 1;
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        next = (index + offsets[event.key] + layouts.length) % layouts.length;
        break;
      default:
        return;
    }
    event.preventDefault();
    const tab = layouts[next];
    if (!tab) return;
    const { id } = tab;
    setLayout(id);
    document.getElementById(`${tabsId}-${id}`)?.focus();
  }

  function renderChecklist(kind: Kind, items: readonly Item[]) {
    return (
      <TemplateChecklist
        key={`${layout}-${kind}`}
        kind={kind}
        items={items}
        archived={archived}
        disabled={disabled}
        open={open}
        reorder={(orderedIds) =>
          settings.write('Checklist order saved.', endpoint, 'PUT', {
            teamId,
            layoutKind: layout,
            checklistKind: kind,
            orderedIds,
          })
        }
      />
    );
  }

  function submit(data: FormData) {
    if (!editor) return Promise.resolve(false);
    const label = String(data.get('label') ?? '');
    switch (editor.action) {
      case 'add':
        return settings.write('Template item added.', endpoint, 'POST', {
          teamId,
          layoutKind: layout,
          checklistKind: editor.kind,
          label,
        });
      case 'edit':
        return settings.write(
          'Template item saved.',
          `${endpoint}/${editor.item.id}`,
          'PATCH',
          { label },
        );
      case 'delete':
        return settings.write(
          'Template item deleted.',
          `${endpoint}/${editor.item.id}`,
          'DELETE',
        );
    }
  }

  return (
    <>
      <RowsState data={settings.loadState} />
      {archived && (
        <p className={styles.status}>
          These templates are read-only because the Team or ART is archived.
        </p>
      )}
      {template && (
        <section className={styles.card}>
          <div
            className={detail.templateTabs}
            role="tablist"
            aria-label="Work item layouts"
          >
            {layouts.map(({ id, label }, index) => (
              <button
                key={id}
                id={`${tabsId}-${id}`}
                type="button"
                role="tab"
                aria-selected={id === layout}
                aria-controls={`${tabsId}-panel-${id}`}
                tabIndex={id === layout ? 0 : -1}
                onClick={() => setLayout(id)}
                onKeyDown={(event) => onTabKey(event, index)}
              >
                {label}
              </button>
            ))}
          </div>
          {layouts.map(({ id }) => (
            <div
              key={id}
              id={`${tabsId}-panel-${id}`}
              role="tabpanel"
              aria-labelledby={`${tabsId}-${id}`}
              tabIndex={id === layout ? 0 : undefined}
              hidden={id !== layout}
            >
              {id === layout && (
                <div className={detail.templatePanel}>
                  {settings.error && !editor && (
                    <div className={styles.problem} role="alert">
                      {settings.error}
                    </div>
                  )}
                  <div className={detail.templateGrid}>
                    {'dor' in template ? (
                      renderChecklist('dor', template.dor)
                    ) : (
                      <div className={detail.templateChecklist}>
                        <h3>
                          <GlossaryTerm termId={termIds.dor}>
                            {headings.dor}
                          </GlossaryTerm>
                        </h3>
                        <div className={detail.lightTemplateNotice}>
                          <KumikoIcon name="info" size={16} />
                          <span>
                            Light stories have no Definition of Ready and no
                            user story statement.
                          </span>
                        </div>
                      </div>
                    )}
                    {renderChecklist('dod', template.dod)}
                  </div>
                  <TemplateNote layout={layout} />
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      {editor && (
        <WorkItemSettingsDialog
          title={
            editor.action === 'delete'
              ? 'Delete template item?'
              : editor.action === 'add'
                ? 'Add template item'
                : 'Edit template item'
          }
          subtitle={headings[editor.kind]}
          submitLabel={
            editor.action === 'delete'
              ? 'Delete item'
              : editor.action === 'add'
                ? 'Add item'
                : 'Save changes'
          }
          danger={editor.action === 'delete'}
          busy={settings.busy}
          error={settings.error}
          close={() => {
            settings.clearError();
            setEditor(undefined);
          }}
          submit={submit}
        >
          {editor.action === 'delete' ? (
            <p>
              Delete “{editor.item.label}” from this template? Existing work
              items keep their checklist entries.
            </p>
          ) : (
            <label className={organization.field}>
              Item label
              <input
                name="label"
                defaultValue={editor.action === 'edit' ? editor.item.label : ''}
                required
              />
            </label>
          )}
        </WorkItemSettingsDialog>
      )}
      {settings.feedback}
    </>
  );
}

function TemplateChecklist({
  kind,
  items,
  archived,
  disabled,
  open,
  reorder,
}: {
  kind: Kind;
  items: readonly Item[];
  archived: boolean;
  disabled: boolean;
  open: (editor: Edit) => void;
  reorder: (ids: string[]) => Promise<boolean>;
}) {
  const dragging = useRef<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number>();
  function move(from: number, to: number) {
    if (disabled || from === to || to < 0 || to >= items.length) return;
    const ids = items.map(({ id }) => id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void reorder(ids);
  }

  return (
    <section
      className={detail.templateChecklist}
      aria-label={`${headings[kind]} template`}
    >
      <div className={detail.templateListHeading}>
        <h3>
          <GlossaryTerm termId={termIds[kind]}>{headings[kind]}</GlossaryTerm>
        </h3>
        <span>
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>
      {items.length ? (
        <ol className={detail.templateList} role="list">
          {items.map((item, index) => (
            <li
              key={item.id}
              data-drop-target={dropIndex === index || undefined}
              onDragOver={(event) => {
                if (
                  dragging.current === null ||
                  dragging.current === index ||
                  disabled
                )
                  return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDropIndex(index);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragging.current !== null) move(dragging.current, index);
                dragging.current = null;
                setDropIndex(undefined);
              }}
            >
              {!archived ? (
                <ReorderHandle
                  label={item.label}
                  disabled={disabled || items.length < 2}
                  moveUp={index > 0 ? () => move(index, index - 1) : undefined}
                  moveDown={
                    index < items.length - 1
                      ? () => move(index, index + 1)
                      : undefined
                  }
                  dragStart={() => {
                    dragging.current = index;
                  }}
                  dragEnd={() => {
                    dragging.current = null;
                    setDropIndex(undefined);
                  }}
                />
              ) : (
                <span />
              )}
              <span className={detail.templateNumber} aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              {archived ? (
                <span>{item.label}</span>
              ) : (
                <>
                  <button
                    type="button"
                    className={detail.templateLabel}
                    aria-label={`Edit ${item.label}`}
                    aria-disabled={disabled}
                    onClick={() => {
                      if (!disabled) open({ action: 'edit', kind, item });
                    }}
                  >
                    {item.label}
                  </button>
                  <button
                    type="button"
                    className={`${detail.iconAction} ${detail.deleteAction}`}
                    aria-label={`Delete ${item.label}`}
                    aria-disabled={disabled}
                    onClick={() => {
                      if (!disabled) open({ action: 'delete', kind, item });
                    }}
                  >
                    <KumikoIcon name="close" size={12} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.description}>No template items yet.</p>
      )}
      {!archived && (
        <button
          type="button"
          className={detail.templateAdd}
          aria-label={`Add item to ${headings[kind]}`}
          aria-disabled={disabled}
          onClick={() => {
            if (!disabled) open({ action: 'add', kind });
          }}
        >
          <KumikoIcon name="add" size={12} />
          Add item
        </button>
      )}
    </section>
  );
}

function ReorderHandle({
  label,
  disabled,
  moveUp,
  moveDown,
  dragStart,
  dragEnd,
}: {
  label: string;
  disabled: boolean;
  moveUp?: () => void;
  moveDown?: () => void;
  dragStart: () => void;
  dragEnd: () => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  useDismissActionDisclosure(menu);
  if (!moveUp && !moveDown)
    return (
      <span className={detail.dragHandle}>
        <KumikoIcon name="drag" size={12} />
      </span>
    );

  function move(action: (() => void) | undefined) {
    closeActionDisclosure(menu.current);
    action?.();
  }

  return (
    <details ref={menu} className={detail.settingsDisclosure}>
      <summary
        className={detail.dragHandle}
        aria-label={`Reorder ${label}`}
        aria-disabled={disabled}
        draggable={!disabled}
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
        onDragStart={(event) => {
          if (disabled) {
            event.preventDefault();
            return;
          }
          if (menu.current) menu.current.open = false;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', label);
          dragStart();
        }}
        onDragEnd={dragEnd}
      >
        <KumikoIcon name="drag" size={12} />
      </summary>
      <div className={`${detail.settingsActions} ${detail.reorderActions}`}>
        <button
          type="button"
          disabled={disabled || !moveUp}
          onClick={() => move(moveUp)}
        >
          Move up
        </button>
        <button
          type="button"
          disabled={disabled || !moveDown}
          onClick={() => move(moveDown)}
        >
          Move down
        </button>
      </div>
    </details>
  );
}

function TemplateNote({ layout }: { layout: Layout }) {
  return (
    <div className={detail.templateNotice}>
      <KumikoIcon name="info" size={16} />
      <div>
        <p>{notes[layout]}</p>
        <div className={detail.templateLegend}>
          <span>On the work item, each checklist line can be</span>
          <span>
            <i aria-hidden="true" />
            Not done
          </span>
          <span>
            <i aria-hidden="true">
              <KumikoIcon name="check" size={11} />
            </i>
            Done
          </span>
          <span>
            <i aria-hidden="true">−</i>N/A (left out of counts)
          </span>
        </div>
        <p className={styles.description}>
          Template changes apply to new items. Existing items keep the checklist
          they were created with. Close checks open DoD items
          {layout !== 'bug' && ' and acceptance criteria'} and asks before
          closing.
        </p>
      </div>
    </div>
  );
}
