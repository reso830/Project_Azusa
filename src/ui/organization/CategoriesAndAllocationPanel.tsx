'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { formatLocalDate } from '@/domain/calendar/iso-week';
import {
  validateArtDefaultTotals,
  type TeamPiAllocationView,
} from '@/domain/categories/rules';
import { pickCurrentPi } from '@/domain/organization/context';
import { KumikoIcon } from '../icons/KumikoIcon';
import { SettingsArtPicker } from '../settings/SettingsArtPicker';
import {
  api,
  ArchiveToggle,
  Editor,
  Field,
  MutationDialog,
  Picker,
  RecordActions,
  RowsState,
  useRows,
  useWrites,
  type PanelProps,
  type RecordState,
  type Writes,
} from './controls';
import styles from './organization.module.css';
import categoryStyles from './work-categories.module.css';

const resource = '/api/categories';
const kinds = [
  { value: 'development', label: 'Development' },
  { value: 'overhead', label: 'Overhead' },
] as const;
const roles = [
  { value: 'standard', label: 'Standard' },
  { value: 'feature', label: 'Feature work' },
  { value: 'maintenance_bugs', label: 'Bugs' },
];
const categoryColors = [
  ['#2E8B57', 'Sea green'],
  ['#C93A3A', 'Red'],
  ['#E8890C', 'Orange'],
  ['#7A4CC2', 'Purple'],
  ['#3F4148', 'Charcoal'],
  ['#2F62C8', 'Blue'],
  ['#11806F', 'Teal'],
  ['#B8407E', 'Magenta'],
  ['#A39C93', 'Warm grey'],
  ['#00B0F0', 'Sky blue'],
] as const;
type Kind = (typeof kinds)[number]['value'];
type Category = RecordState & {
  kind: Kind;
  shortLabel: string;
  color: string;
  semanticRole: string | null;
  defaultPct: number | null;
  isReferenced: boolean;
};
type Catalog = {
  categories: Category[];
  activeDevelopmentTotalPct: number;
  driftedAllocations: {
    teamId: string;
    teamName: string;
    piId: string;
    piName: string;
    effectiveTotalPct: number;
  }[];
};
type Draft = Record<string, string>;

function useResult<T>(path: string | null, revision: number) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    value?: T;
    error?: string;
  }>();
  const key = path && JSON.stringify([path, revision, attempt]);
  useEffect(() => {
    if (!path || !key) return;
    const controller = new AbortController();
    api<T>(path, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setResult({ key, value });
      },
      (error: Error) => {
        if (!controller.signal.aborted)
          setResult({ key, error: error.message });
      },
    );
    return () => controller.abort();
  }, [key, path]);
  const current = result?.key === key ? result : undefined;
  return {
    value: current?.value,
    loading: Boolean(path && !current),
    error: current?.error,
    retry: () => retry((value) => value + 1),
  };
}

function pickRecord<T extends RecordState>(records: T[], selected: string) {
  return (
    records.find(({ id }) => id === selected) ??
    records.find(({ recordStatus }) => recordStatus === 'active') ??
    records[0]
  );
}

function recordOptions(records: RecordState[]) {
  return records.map(({ id, name, recordStatus }) => ({
    value: id,
    label: recordStatus === 'archived' ? `${name} (Archived)` : name,
  }));
}

function percentage(value: string) {
  return /^\d+$/.test(value) && Number(value) <= 100 ? Number(value) : NaN;
}

function Total({ count, total }: { count: number; total: number }) {
  const valid = count > 0 && total === 100;
  return (
    <span
      className={`${styles.allocationTotal} ${valid ? styles.totalValid : ''}`}
      role="status"
    >
      {count === 0 ? (
        'Not configured'
      ) : !Number.isFinite(total) ? (
        'Enter a whole number from 0 to 100'
      ) : valid ? (
        <>
          100% <KumikoIcon name="check" size={14} />
        </>
      ) : (
        `${total}% — must total 100%`
      )}
    </span>
  );
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      className={styles.swatch}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    />
  );
}

function PercentInput({
  label,
  value,
  disabled,
  optional,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  optional?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <input
      className={styles.percentInput}
      type="text"
      inputMode="numeric"
      aria-label={label}
      aria-invalid={
        !(optional && value === '') && !Number.isFinite(percentage(value))
      }
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function MutationError({ message }: { message?: string }) {
  return message ? (
    <p className={styles.error} role="alert">
      {message}
    </p>
  ) : null;
}

function CategoryEditor({
  trainId,
  category,
  writes,
  close,
  onSaved,
}: {
  trainId: string;
  category?: Category;
  writes: Writes;
  close: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<Kind>(category?.kind ?? 'development');
  const [role, setRole] = useState(category?.semanticRole ?? 'standard');
  const [color, setColor] = useState(category?.color ?? '#2F62C8');
  const [allocation, setAllocation] = useState(
    String(category?.defaultPct ?? 0),
  );
  const path = category ? `${resource}/${category.id}` : resource;
  return (
    <div className={categoryStyles.editor}>
      <Editor
        title={category ? `Edit ${category.name}` : 'New category'}
        submitLabel={category ? 'Save' : 'Create category'}
        busy={writes.busy}
        error={writes.errorFor(path)}
        close={close}
        submit={async (data) => {
          const defaultPct = Number(allocation);
          const changedAllocation =
            kind === 'development' && defaultPct !== category?.defaultPct;
          const saved = await writes.write(
            path,
            category ? 'PATCH' : 'POST',
            {
              ...Object.fromEntries(data),
              ...(!category && { trainId }),
              ...(kind === 'overhead' && { semanticRole: null }),
              ...(changedAllocation && { defaultPct }),
            },
            path,
          );
          if (saved && (changedAllocation || kind !== category?.kind))
            onSaved();
          return saved;
        }}
      >
        <div className={categoryStyles.nameFields}>
          <Field label="Name" name="name" value={category?.name} required />
          <Field
            label="Short label"
            name="shortLabel"
            value={category?.shortLabel}
            required
          />
        </div>
        <fieldset
          className={`${styles.colorChoices} ${categoryStyles.colours}`}
        >
          <legend>Colour</legend>
          <input type="hidden" name="color" value={color} />
          {categoryColors.map(([swatch, name]) => (
            <button
              key={swatch}
              type="button"
              aria-label={name}
              title={name}
              aria-pressed={swatch.toUpperCase() === color.toUpperCase()}
              style={{ backgroundColor: swatch }}
              onClick={() => setColor(swatch)}
            />
          ))}
          <label
            className={styles.customColour}
            data-selected={
              !categoryColors.some(
                ([swatch]) => swatch.toUpperCase() === color.toUpperCase(),
              )
            }
          >
            <span aria-hidden="true">+</span>
            <input
              type="color"
              aria-label="Custom colour"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </label>
        </fieldset>
        <fieldset className={categoryStyles.choiceGroup}>
          <legend>Planned in</legend>
          <div className={categoryStyles.segments}>
            {kinds.map(({ value }) => (
              <label key={value}>
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  disabled={category?.isReferenced && category.kind !== value}
                />
                <span>
                  {value === 'development' ? 'Story points' : 'Hours'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {kind === 'development' && (
          <fieldset className={categoryStyles.choiceGroup}>
            <legend>Used for</legend>
            <div className={categoryStyles.segments}>
              {roles.map(({ value, label }) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="semanticRole"
                    value={value}
                    aria-label={label}
                    checked={role === value}
                    onChange={() => setRole(value)}
                  />
                  <span>{value === 'standard' ? '—' : label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {kind === 'development' && (
          <label
            className={`${styles.field} ${categoryStyles.editorAllocation}`}
          >
            Capacity allocation
            <span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                value={allocation}
                onChange={(event) => setAllocation(event.target.value)}
              />
              <span aria-hidden="true">%</span>
            </span>
          </label>
        )}
      </Editor>
    </div>
  );
}

function ActiveCategoryActions({
  category,
  developmentTotal,
  writes,
  edit,
}: {
  category: Category;
  developmentTotal: number;
  writes: Writes;
  edit: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const editItem = useRef<HTMLButtonElement>(null);
  const archiveItem = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const noteId = useId();
  const specialRole =
    category.semanticRole === 'feature'
      ? 'Feature work'
      : category.semanticRole === 'maintenance_bugs'
        ? 'Bugs'
        : null;
  const archiveNote = specialRole
    ? `Used for ${specialRole}: give that to another category first`
    : undefined;
  const path = `${resource}/${category.id}`;

  useEffect(() => {
    if (!menuOpen) return;
    function dismissOutside(event: MouseEvent) {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('click', dismissOutside, true);
    return () => document.removeEventListener('click', dismissOutside, true);
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
    trigger.current?.focus();
  }

  function openMenu(item = editItem) {
    setMenuOpen(true);
    requestAnimationFrame(() => item.current?.focus());
  }

  function keyboard(event: KeyboardEvent) {
    if (event.key === 'Escape' && menuOpen) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const selectLast =
      event.key === 'End' ||
      (event.key === 'ArrowUp'
        ? document.activeElement !== archiveItem.current
        : event.key === 'ArrowDown' &&
          document.activeElement === editItem.current);
    const item = selectLast ? archiveItem : editItem;
    if (menuOpen) item.current?.focus();
    else openMenu(item);
  }

  function closeArchive() {
    writes.clearError();
    setArchiving(false);
  }

  return (
    <>
      <div
        ref={menu}
        className={categoryStyles.activeMenu}
        onKeyDown={keyboard}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setMenuOpen(false);
        }}
      >
        <button
          ref={trigger}
          type="button"
          aria-label={`Actions for ${category.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => (menuOpen ? closeMenu() : openMenu())}
        >
          <KumikoIcon name="more" size={16} />
        </button>
        {menuOpen && (
          <div
            id={menuId}
            className={categoryStyles.menuItems}
            role="menu"
            aria-label={`Actions for ${category.name}`}
          >
            <button
              ref={editItem}
              type="button"
              role="menuitem"
              aria-disabled={writes.busy}
              onClick={() => {
                if (writes.busy) return;
                closeMenu();
                edit();
              }}
            >
              Edit
            </button>
            <hr role="separator" />
            <button
              ref={archiveItem}
              type="button"
              role="menuitem"
              aria-label="Archive"
              aria-disabled={Boolean(archiveNote || writes.busy)}
              aria-describedby={archiveNote ? noteId : undefined}
              onClick={() => {
                if (archiveNote || writes.busy) return;
                closeMenu();
                writes.clearError();
                setArchiving(true);
              }}
            >
              Archive
              {archiveNote && <small id={noteId}>{archiveNote}</small>}
            </button>
          </div>
        )}
      </div>
      {archiving && (
        <MutationDialog
          title={`Archive ${category.name}?`}
          className={categoryStyles.archiveConfirmation}
          busy={writes.busy}
          close={closeArchive}
        >
          <p>
            {category.name} won’t be offered for new work items. Items that
            already use it keep it.
          </p>
          {category.defaultPct !== null && category.defaultPct > 0 && (
            <p>
              Its {category.defaultPct}% default is freed up, so the Development
              total drops to {developmentTotal - category.defaultPct}% until you
              give it to other categories.
            </p>
          )}
          <MutationError message={writes.errorFor(path)} />
          <div className={styles.actions}>
            <button type="button" onClick={closeArchive} disabled={writes.busy}>
              Cancel
            </button>
            <button
              type="button"
              className={styles.primary}
              disabled={writes.busy}
              onClick={async () => {
                if (
                  await writes.write(
                    path,
                    'PATCH',
                    { recordStatus: 'archived' },
                    path,
                  )
                )
                  closeArchive();
              }}
            >
              Archive
            </button>
          </div>
        </MutationDialog>
      )}
    </>
  );
}

function ArtWorkCategories({
  train,
  picker,
  catalog,
  archived,
  setArchived,
  writes,
}: {
  train: RecordState;
  picker: ReactNode;
  catalog: ReturnType<typeof useResult<Catalog>>;
  archived: boolean;
  setArchived: (value: boolean) => void;
  writes: Writes;
}) {
  const [editing, setEditing] = useState<Category | 'new'>();
  const [draft, setDraft] = useState<Draft>({});
  const [reordering, setReordering] = useState(false);
  const readOnly = train.recordStatus === 'archived';
  const catalogValue = catalog.value;
  const rows = catalogValue?.categories ?? [];
  const development = rows.filter(
    ({ kind, recordStatus }) =>
      kind === 'development' && recordStatus === 'active',
  );
  const defaults = development.map((category) => ({
    ...category,
    defaultPct: percentage(draft[category.id] ?? String(category.defaultPct)),
  }));
  const totals = validateArtDefaultTotals(defaults);
  const defaultsPath = `${resource}/defaults`;
  const reorderPath = `${resource}/reorder`;
  const busy = readOnly || writes.busy;
  const canReorder =
    !readOnly &&
    kinds.some(
      ({ value }) =>
        rows.filter(
          ({ kind, recordStatus }) =>
            kind === value && recordStatus === 'active',
        ).length > 1,
    );

  function open(value?: Category | 'new') {
    writes.clearError();
    setEditing(value);
  }

  async function saveDefaults(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !totals.artDefaultsValid) return;
    const allocations = defaults.map(({ id, defaultPct }) => ({
      categoryId: id,
      defaultPct,
    }));
    if (
      await writes.write(
        defaultsPath,
        'PUT',
        { trainId: train.id, allocations },
        defaultsPath,
      )
    )
      setDraft({});
  }

  function move(
    kind: Kind,
    group: Category[],
    index: number,
    direction: number,
  ) {
    const target = index + direction;
    const row = group[index];
    const neighbor = group[target];
    if (!row || !neighbor) return;
    const orderedIds = group.map(({ id }) => id);
    orderedIds[index] = neighbor.id;
    orderedIds[target] = row.id;
    void writes.write(
      reorderPath,
      'POST',
      { trainId: train.id, kind, orderedIds },
      reorderPath,
    );
  }

  return (
    <section
      className={categoryStyles.catalog}
      aria-label="ART Work Categories"
    >
      <div className={categoryStyles.toolbar}>
        {picker}
        <div className={categoryStyles.toolbarActions}>
          {!readOnly && (canReorder || reordering) && (
            <button
              className={categoryStyles.reorder}
              type="button"
              aria-pressed={reordering}
              disabled={writes.busy}
              onClick={() => setReordering((value) => !value)}
            >
              Reorder
            </button>
          )}
          <ArchiveToggle
            checked={archived}
            change={(value) => {
              open();
              setArchived(value);
            }}
          />
          {!readOnly && (
            <button
              type="button"
              className={categoryStyles.addCategory}
              aria-label="Add Category"
              onClick={() => open('new')}
              disabled={writes.busy || !catalog.value}
            >
              <KumikoIcon name="add" size={12} />
              Category
            </button>
          )}
        </div>
      </div>
      {readOnly && <p className={styles.muted}>Archived ART — read-only</p>}
      {editing && (
        <CategoryEditor
          key={editing === 'new' ? 'new' : editing.id}
          trainId={train.id}
          category={editing === 'new' ? undefined : editing}
          writes={writes}
          close={() => open()}
          onSaved={() => {
            if (editing === 'new') return;
            setDraft((current) => {
              const next = { ...current };
              delete next[editing.id];
              return next;
            });
          }}
        />
      )}
      <RowsState data={catalog} />
      <MutationError message={writes.errorFor(reorderPath)} />
      {catalogValue && (
        <form onSubmit={saveDefaults} data-reordering={reordering}>
          <div
            className={`${categoryStyles.row} ${categoryStyles.columnHeadings}`}
          >
            <span className={categoryStyles.nameColumn}>Category</span>
            <span>Short label</span>
            <span>Kind</span>
            <span>Used for</span>
            <span>Allocation</span>
          </div>
          {rows.length === 0 && (
            <p className={categoryStyles.empty}>
              No work categories configured for this ART.
            </p>
          )}
          {kinds.map(({ value: kind, label }) => {
            const active = rows.filter(
              (row) => row.kind === kind && row.recordStatus === 'active',
            );
            const group = [
              ...active,
              ...rows.filter(
                (row) => row.kind === kind && row.recordStatus === 'archived',
              ),
            ];
            return (
              <section
                key={kind}
                className={categoryStyles.group}
                aria-label={label}
                data-kind={kind}
              >
                {group.map((row, index) => (
                  <div
                    key={row.id}
                    className={categoryStyles.row}
                    role="group"
                    aria-label={row.name}
                  >
                    <Swatch color={row.color} />
                    <span className={categoryStyles.categoryName}>
                      {row.name}
                      {row.recordStatus === 'archived' && (
                        <span className={styles.badge}>Archived</span>
                      )}
                    </span>
                    <span>{row.shortLabel}</span>
                    <span className={categoryStyles.kind}>{label}</span>
                    <span>
                      {row.semanticRole === 'feature'
                        ? 'Feature work'
                        : row.semanticRole === 'maintenance_bugs'
                          ? 'Bugs'
                          : '—'}
                    </span>
                    {kind === 'development' ? (
                      <div className={categoryStyles.allocation}>
                        {readOnly || row.recordStatus === 'archived' ? (
                          <span>{row.defaultPct}%</span>
                        ) : (
                          <>
                            <PercentInput
                              label={`${row.name} ART default percentage`}
                              value={draft[row.id] ?? String(row.defaultPct)}
                              disabled={writes.busy}
                              onChange={(value) =>
                                setDraft({ ...draft, [row.id]: value })
                              }
                            />
                            <span aria-hidden="true">%</span>
                          </>
                        )}
                      </div>
                    ) : (
                      <span className={categoryStyles.allocation}>Hours</span>
                    )}
                    {!readOnly && (
                      <div className={categoryStyles.rowActions}>
                        {row.recordStatus === 'archived' ? (
                          <RecordActions
                            record={row}
                            resource={resource}
                            writes={writes}
                            edit={() => open(row)}
                            icon
                          />
                        ) : reordering ? (
                          <div className={categoryStyles.reorderActions}>
                            <button
                              type="button"
                              aria-label="Move up"
                              disabled={busy || index === 0}
                              onClick={() => move(kind, active, index, -1)}
                            >
                              <KumikoIcon name="chevron" size={13} />
                            </button>
                            <button
                              type="button"
                              aria-label="Move down"
                              disabled={busy || index === active.length - 1}
                              onClick={() => move(kind, active, index, 1)}
                            >
                              <KumikoIcon name="chevron" size={13} />
                            </button>
                          </div>
                        ) : (
                          <ActiveCategoryActions
                            category={row}
                            developmentTotal={
                              catalogValue.activeDevelopmentTotalPct
                            }
                            writes={writes}
                            edit={() => open(row)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            );
          })}
          <div className={`${categoryStyles.row} ${categoryStyles.totalRow}`}>
            <strong className={categoryStyles.nameColumn}>
              Development total
            </strong>
            <Total
              count={development.length}
              total={totals.activeDevelopmentTotalPct}
            />
          </div>
          {catalogValue.driftedAllocations.length > 0 && (
            <div className={styles.driftNotice} role="status">
              <strong>Drift warning</strong>
              <ul>
                {catalogValue.driftedAllocations.map(
                  ({ teamId, teamName, piId, piName, effectiveTotalPct }) => (
                    <li key={`${teamId}:${piId}`}>
                      {teamName} · {piName}{' '}
                      <span className={styles.mono}>{effectiveTotalPct}%</span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}
          <MutationError message={writes.errorFor(defaultsPath)} />
          {Object.keys(draft).length > 0 && (
            <div className={`${styles.actions} ${categoryStyles.save}`}>
              <button
                type="button"
                onClick={() => setDraft({})}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                className={styles.primary}
                type="submit"
                disabled={
                  busy ||
                  !totals.artDefaultsValid ||
                  !defaults.some(
                    ({ id, defaultPct }) =>
                      rows.find((row) => row.id === id)?.defaultPct !==
                      defaultPct,
                  )
                }
              >
                Save ART defaults
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}

function TeamAllocationForm({
  view,
  path,
  readOnly,
  writes,
}: {
  view?: TeamPiAllocationView;
  path: string | null;
  readOnly: boolean;
  writes: Writes;
}) {
  const [draft, setDraft] = useState<Draft>({});
  const rows = (view?.items ?? []).map((item) => {
    const input =
      draft[item.categoryId] ??
      (item.overridePct === null ? '' : String(item.overridePct));
    const overridePct = input === '' ? null : percentage(input);
    return {
      ...item,
      input,
      savedOverride: item.overridePct,
      overridePct,
      effectivePct: overridePct ?? item.artDefaultPct,
    };
  });
  const total = rows.reduce((sum, { effectivePct }) => sum + effectivePct, 0);
  const changed = rows.some(
    ({ savedOverride, overridePct }) => savedOverride !== overridePct,
  );
  const busy = readOnly || writes.busy || !rows.length;
  const savePath = `${resource}/allocations`;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || total !== 100 || !view || !changed) return;
    const { teamId, piId } = view;
    const overrides = rows.map(({ categoryId, overridePct }) => ({
      categoryId,
      overridePct,
    }));
    if (
      await writes.write(savePath, 'PUT', { teamId, piId, overrides }, savePath)
    )
      setDraft({});
  }

  return (
    <form onSubmit={save}>
      {view && (
        <div className={styles.allocationSummary}>
          <span>Effective development total</span>
          <Total count={rows.length} total={total} />
        </div>
      )}
      {view?.artConfigStatus === 'invalid' && (
        <p className={styles.driftNotice}>
          ART defaults total {view.artDefaultTotalPct}%. Adjust this Team
          allocation to 100% before saving.
        </p>
      )}
      {view?.hasDriftWarning && (
        <p className={styles.driftNotice} role="status">
          <strong>Drift warning</strong> · Saved allocation totals{' '}
          {view.effectiveTotalPct}%.
        </p>
      )}
      {rows.length > 0 && (
        <table
          className={`${styles.table} ${styles.allocationTable}`}
          aria-label="Team PI development allocation"
        >
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">ART default</th>
              <th scope="col">Team override</th>
              <th scope="col">Effective</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(
              ({
                categoryId,
                name,
                color,
                artDefaultPct,
                input,
                effectivePct,
              }) => (
                <tr key={categoryId}>
                  <th scope="row">
                    <span className={styles.categoryIdentity}>
                      <Swatch color={color} />
                      {name}
                    </span>
                  </th>
                  <td className={styles.mono}>{artDefaultPct}%</td>
                  <td>
                    <div
                      className={`${styles.actions} ${styles.overrideControls}`}
                    >
                      <PercentInput
                        label={`${name} override percentage`}
                        value={input}
                        disabled={busy}
                        optional
                        onChange={(value) =>
                          setDraft({ ...draft, [categoryId]: value })
                        }
                      />
                      <span
                        className={
                          input === '' ? styles.inheritBadge : styles.badge
                        }
                      >
                        {input === '' ? 'Inherit' : 'Override'}
                      </span>
                      {input !== '' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setDraft({ ...draft, [categoryId]: '' })
                          }
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </td>
                  <td className={styles.mono}>
                    {Number.isFinite(effectivePct) ? `${effectivePct}%` : '—'}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}
      <MutationError
        message={
          writes.errorFor(savePath) ??
          (path ? writes.errorFor(path) : undefined)
        }
      />
      <div className={`${styles.actions} ${styles.allocationFooter}`}>
        <button
          type="submit"
          className={styles.primary}
          disabled={busy || total !== 100 || !changed}
        >
          Save Team allocation
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (path && (await writes.write(path, 'DELETE', undefined, path)))
              setDraft({});
          }}
        >
          Reset all to ART defaults
        </button>
      </div>
    </form>
  );
}

function TeamPiAllocation({
  train,
  writes,
}: {
  train: RecordState;
  writes: Writes;
}) {
  const [showArchived, setShowArchived] = useState(false);
  const [teamId, setTeam] = useState('');
  const [piId, setPi] = useState('');
  const query = `trainId=${train.id}&includeArchived=${showArchived}`;
  const teams = useRows<RecordState>(`teams?${query}`, 0);
  const pis = useRows<RecordState & { startDate: string; endDate: string }>(
    `pis?${query}`,
    0,
  );
  const team = pickRecord(teams.rows, teamId);
  const today = formatLocalDate(
    new Date(),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ).replaceAll('/', '-');
  const pi =
    pis.rows.find(({ id }) => id === piId) ??
    pickCurrentPi(pis.rows, today) ??
    pis.rows[0];
  const path =
    team && pi
      ? `${resource}/allocations?teamId=${team.id}&piId=${pi.id}`
      : null;
  const allocation = useResult<TeamPiAllocationView>(path, writes.revision);
  const readOnly = [train, team, pi].some(
    (record) => record?.recordStatus === 'archived',
  );
  return (
    <section className={styles.card} aria-label="Team PI Allocation">
      <div className={styles.toolbar}>
        <h2>Team PI Allocation</h2>
        {readOnly && <span className={styles.badge}>Archived — read-only</span>}
        <ArchiveToggle
          label="Show archived Teams/PIs"
          checked={showArchived}
          change={setShowArchived}
        />
      </div>
      <div className={`${styles.filters} ${styles.allocationPickers}`}>
        <Picker
          label="Team"
          value={team?.id ?? ''}
          change={setTeam}
          options={recordOptions(teams.rows)}
          placeholder="Select Team"
        />
        <Picker
          label="PI"
          value={pi?.id ?? ''}
          change={setPi}
          options={recordOptions(pis.rows)}
          placeholder="Select PI"
        />
      </div>
      <RowsState data={teams} />
      <RowsState data={pis} />
      <RowsState
        data={allocation}
        empty={
          !path && !teams.loading && !pis.loading && !teams.error && !pis.error
            ? 'Add a Team and PI in this ART to configure allocation.'
            : undefined
        }
      />
      <TeamAllocationForm
        key={path}
        view={allocation.value}
        path={path}
        readOnly={readOnly}
        writes={writes}
      />
    </section>
  );
}

function ArtAllocation({
  train,
  picker,
  writes,
  catalogOnly,
}: {
  train: RecordState;
  picker: ReactNode;
  writes: Writes;
  catalogOnly: boolean;
}) {
  const [archived, setArchived] = useState(false);
  const catalog = useResult<Catalog>(
    `${resource}?trainId=${train.id}&includeArchived=${archived}`,
    writes.revision,
  );
  return (
    <>
      <ArtWorkCategories
        train={train}
        picker={picker}
        catalog={catalog}
        archived={archived}
        setArchived={setArchived}
        writes={writes}
      />
      {!catalogOnly && <TeamPiAllocation train={train} writes={writes} />}
    </>
  );
}

export function CategoriesAndAllocationPanel({
  onMutated,
  catalogOnly = false,
}: PanelProps & { catalogOnly?: boolean }) {
  const [trainId, setTrain] = useState('');
  const trains = useRows<RecordState>('trains?includeArchived=true', 0);
  const writes = useWrites(onMutated);
  const train = pickRecord(trains.rows, trainId);
  return (
    <div className={styles.stack}>
      {train ? (
        <ArtAllocation
          key={train.id}
          train={train}
          picker={
            <SettingsArtPicker
              arts={trains.rows}
              value={train.id}
              onChange={(id) => {
                writes.clearError();
                setTrain(id);
              }}
            />
          }
          writes={writes}
          catalogOnly={catalogOnly}
        />
      ) : (
        <div className={categoryStyles.catalog}>
          <RowsState
            data={trains}
            empty="Create an ART in ARTs and teams to configure categories."
          />
        </div>
      )}
    </div>
  );
}
