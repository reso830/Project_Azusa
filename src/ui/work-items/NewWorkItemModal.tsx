'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { input } from 'zod';
import type { RegistryView } from '@/domain/registry/read-models';
import type {
  TagSummary,
  TeamTemplatesView,
  WorkItemDetail,
} from '@/domain/work-items/read-models';
import type { CreateWorkItemSchema } from '@/domain/work-items/schemas';
import {
  CANONICAL_WORKFLOW_DEFINITIONS,
  CANONICAL_WORKFLOW_STATES,
} from '@/domain/work-items/constants';
import {
  deriveWorkItemLayout,
  deriveWorkItemTypeFromCategory,
  getCloseActionLabel,
} from '@/domain/work-items/layout';
import { computeChecklistProgress } from '@/domain/work-items/checklists';
import { normalizeTagName } from '@/domain/work-items/tags';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api, MutationDialog } from '../organization/controls';
import { WorkItemSelect } from '../registry/WorkItemPickers';
import { useOrganizationContext } from '../shell/OrganizationContext';
import {
  readDevelopmentCategories,
  type DevelopmentCategory,
} from './WorkItemActionForm';
import { WorkItemDetailView, type WorkItemPatch } from './WorkItemDetailView';
import type { WorkItemWrite } from './WorkItemFields';
import styles from './work-items.module.css';

type Input = input<typeof CreateWorkItemSchema>;
type Draft = {
  fields: Input;
  criteria: { id: string; label: string }[];
  steps: { id: string; label: string }[];
  tags: { id: string; name: string }[];
};
type DraftData = {
  teamId: string;
  options: WorkItemDetail['pickerOptions'];
  templates: TeamTemplatesView['templates'];
};
const layouts = {
  full_story: 'Full Story',
  light_story: 'Light Story',
  bug: 'Bug',
};
const settings = '/settings/organization/arts-and-teams';

function blankDraft(
  teamId: string,
  projectId: string,
  categoryId: string,
  featureId?: string,
  piId?: string,
): Draft {
  return {
    fields: { teamId, projectId, categoryId, featureId, piId, title: '' },
    criteria: [],
    steps: [],
    tags: [],
  };
}

function draftDetail(
  draft: Draft,
  category: DevelopmentCategory,
  registry: RegistryView,
  data: DraftData,
): WorkItemDetail {
  const { fields } = draft;
  const itemType = deriveWorkItemTypeFromCategory(category);
  const layout = deriveWorkItemLayout(itemType, category.semanticRole);
  const project = data.options.projects.find(
    ({ id }) => id === fields.projectId,
  );
  const feature = registry.features.find(({ id }) => id === fields.featureId);
  const team = registry.teams.find(({ id }) => id === fields.teamId);
  const train = registry.trains.find(
    ({ id }) => id === registry.selectedTrainId,
  );
  const owner = data.options.members.find(({ id }) => id === fields.ownerId);
  const pi = data.options.pis.find(({ id }) => id === fields.piId);
  const sprint = data.options.sprints.find(({ id }) => id === fields.sprintId);
  const milestone = data.options.milestones.find(
    ({ id }) => id === fields.milestoneId,
  );
  const template = data.templates[layout];
  const checklists: WorkItemDetail['checklists'] = {};
  for (const [kind, rows] of [
    ['ac', itemType === 'story' ? draft.criteria : undefined],
    ['dor', 'dor' in template ? template.dor : undefined],
    ['dod', template.dod],
  ] as const) {
    if (!rows) continue;
    const items = rows.map(({ id, label }, sortOrder) => ({
      id,
      label,
      sortOrder,
      checklistKind: kind,
      status: 'not_done' as const,
      source: kind === 'ac' ? ('custom' as const) : ('template' as const),
    }));
    checklists[kind] = { items, ...computeChecklistProgress(items) };
  }
  const workflow = CANONICAL_WORKFLOW_DEFINITIONS[itemType === 'bug' ? 1 : 0];
  const states = workflow.stateSlugs.flatMap((slug) =>
    CANONICAL_WORKFLOW_STATES.filter((state) => state.slug === slug),
  );
  const warnings: WorkItemDetail['warnings'][number][] = [];
  if (feature && pi && feature.piId !== pi.id)
    warnings.push({
      code: 'featurePiMismatch',
      message: `Feature ${feature.featureKey} is planned in ${feature.piName}.`,
    });
  if (milestone && fields.targetDate && fields.targetDate > milestone.date)
    warnings.push({
      code: 'targetAfterMilestone',
      message: `Target date is after ${milestone.name}.`,
    });
  return {
    id: '',
    workItemKey: '',
    affectedRiskLinksOnDelete: [],
    affectedRiskLinksOnTeamMove: [],
    dependencies: { predecessors: [], successors: [], external: [] },
    itemType,
    layout,
    title: fields.title,
    trainId: train?.id ?? '',
    trainName: train?.name ?? '',
    projectId: fields.projectId,
    projectName: project?.name ?? '',
    projectColor: project?.color ?? '',
    teamId: fields.teamId,
    teamName: team?.name ?? '',
    categoryId: category.id,
    categoryName: category.name,
    categoryColor: category.color,
    categoryShortLabel: category.shortLabel,
    featureId: fields.featureId ?? null,
    featureKey: feature?.featureKey ?? null,
    featureName: feature?.name ?? null,
    featureColorToken: feature?.colorToken ?? null,
    piId: fields.piId ?? null,
    piName: pi?.name ?? null,
    sprintId: fields.sprintId ?? null,
    sprintName: sprint?.name ?? null,
    ownerId: fields.ownerId ?? null,
    ownerName: owner?.name ?? null,
    ownerInitials: owner?.initials ?? null,
    ownerAvatarColor: owner?.avatarColor ?? null,
    bugSeverity: fields.bug?.severity ?? null,
    sizeSp: fields.sizeSp ?? null,
    state: states[0] ?? null,
    isRemoved: false,
    removedReason: null,
    removedNote: null,
    commitmentType: fields.commitmentType ?? 'committed',
    isBlocked: false,
    blockedReason: null,
    tags: draft.tags,
    mutationVersion: 0,
    createdByDuplicate: false,
    closeActionLabel: getCloseActionLabel(layout, category.shortLabel),
    description: fields.description ?? '',
    stretchReason: fields.stretchReason ?? null,
    targetDate: fields.targetDate ?? null,
    milestoneId: fields.milestoneId ?? null,
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    createdByDisplayName: '',
    updatedByDisplayName: '',
    userStory: fields.userStory ?? null,
    bug: fields.bug ?? null,
    warnings,
    workflow: { id: '', name: workflow.name, states },
    checklists,
    reproSteps: draft.steps.map(({ id, label }, sortOrder) => ({
      id,
      stepText: label,
      sortOrder,
    })),
    comments: [],
    history: [],
    relatedSourceItem: null,
    canDelete: false,
    deleteBlockedReason: null,
    pickerOptions: data.options,
  };
}

export function NewWorkItemModal({
  trainId,
  projectId,
  teamId: initialTeam,
  featureId,
  piId,
  close,
  created,
}: {
  trainId?: string;
  projectId?: string;
  teamId?: string;
  featureId?: string;
  piId?: string;
  close: () => void;
  created: (item: WorkItemDetail, another: boolean) => void;
}) {
  const { selected, timeZone } = useOrganizationContext();
  const [scope, setScope] = useState(trainId ?? selected.train?.id ?? '');
  const [catalog, setCatalog] = useState<{
    scope: string;
    registry: RegistryView;
    categories: DevelopmentCategory[];
  }>();
  const [categoryId, setCategory] = useState('');
  const [draft, setDraft] = useState<Draft>();
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState<DraftData>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftNumber, setDraftNumber] = useState(0);
  const [createdKey, setCreatedKey] = useState('');
  const saving = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    void api<RegistryView>(
      scope
        ? `/api/registry?trainId=${encodeURIComponent(scope)}`
        : '/api/registry',
      abort.signal,
    )
      .then(async (registry) => {
        const active = registry.trains.find(
          ({ id, recordStatus }) =>
            id === registry.selectedTrainId && recordStatus === 'active',
        );
        const fallback = registry.trains.find(
          ({ recordStatus }) => recordStatus === 'active',
        );
        if (abort.signal.aborted) return;
        if (!trainId && !active && fallback && scope !== fallback.id) {
          setScope(fallback.id);
          return;
        }
        const categories = active
          ? await readDevelopmentCategories(active.id, abort.signal)
          : [];
        if (!abort.signal.aborted) setCatalog({ scope, registry, categories });
      })
      .catch((cause: Error) => {
        if (!abort.signal.aborted) setError(cause.message);
      });
    return () => abort.abort();
  }, [scope, trainId]);

  const teamId = draft?.fields.teamId;
  useEffect(() => {
    if (!teamId || !editing) return;
    const abort = new AbortController();
    const query = new URLSearchParams({ teamId });
    Promise.all([
      api<WorkItemDetail['pickerOptions']>(
        `/api/work-items/draft-options?${query}&tz=${encodeURIComponent(timeZone)}`,
        abort.signal,
      ),
      api<TeamTemplatesView>(
        `/api/settings/work-item-templates?${query}`,
        abort.signal,
      ),
    ]).then(
      ([options, templates]) => {
        if (!abort.signal.aborted)
          setData({ teamId, options, templates: templates.templates });
      },
      (cause: Error) => {
        if (!abort.signal.aborted) setError(cause.message);
      },
    );
    return () => abort.abort();
  }, [teamId, editing, timeZone]);

  const current = catalog?.scope === scope ? catalog : undefined;
  const registry = current?.registry;
  const categories = current?.categories ?? [];
  const activeTeams =
    registry?.teams.filter(({ recordStatus }) => recordStatus === 'active') ??
    [];
  const category = categories.find(
    ({ id }) => id === (categoryId || categories[0]?.id),
  );
  const art = registry?.trains.find(
    ({ id }) => id === registry.selectedTrainId,
  );
  const detail =
    draft && category && registry && data?.teamId === draft.fields.teamId
      ? draftDetail(draft, category, registry, data)
      : undefined;
  function next() {
    const team =
      activeTeams.find(({ id }) => id === (initialTeam ?? selected.team?.id)) ??
      activeTeams[0];
    if (!category || !team || !registry) return;
    const project = registry.projects.find(({ id }) => id === projectId);
    setDraft((previous) =>
      previous
        ? {
            ...previous,
            fields: { ...previous.fields, categoryId: category.id },
          }
        : blankDraft(team.id, project?.id ?? '', category.id, featureId, piId),
    );
    setError('');
    setEditing(true);
  }
  async function patch(fields: WorkItemPatch) {
    setDraft(
      (previous) =>
        previous && {
          ...previous,
          fields: {
            ...previous.fields,
            ...fields,
            ...(fields.userStory && {
              userStory: { ...previous.fields.userStory, ...fields.userStory },
            }),
            ...(fields.bug && {
              bug: { ...previous.fields.bug, ...fields.bug },
            }),
            ...(fields.sprintId && {
              piId: data?.options.sprints.find(
                ({ id }) => id === fields.sprintId,
              )?.piId,
            }),
          },
        },
    );
    return true;
  }
  const write: WorkItemWrite = async (method, path, body) => {
    const [kind, key] = path.split('/').slice(1);
    const values = body as
      | {
          label?: string;
          stepText?: string;
          orderedIds?: string[];
          tagId?: string;
          name?: string;
        }
      | undefined;
    if (kind === 'tags') {
      if (method === 'DELETE') {
        setDraft(
          (prev) =>
            prev && { ...prev, tags: prev.tags.filter(({ id }) => id !== key) },
        );
        return true;
      }
      try {
        const label = values?.tagId
          ? (await api<TagSummary[]>('/api/tags')).find(
              ({ id }) => id === values.tagId,
            )?.name
          : normalizeTagName(values?.name ?? '');
        if (!label) throw new Error('Choose a valid tag.');
        setDraft(
          (prev) =>
            prev &&
            (prev.tags.some(({ name }) => name === label)
              ? prev
              : { ...prev, tags: [...prev.tags, { id: label, name: label }] }),
        );
        return true;
      } catch (cause) {
        setError((cause as Error).message);
        return false;
      }
    }
    if (kind !== 'checklists' && kind !== 'repro-steps') return false;
    const field = kind === 'checklists' ? 'criteria' : 'steps';
    const label = values?.label ?? values?.stepText;
    if ((method === 'POST' || method === 'PATCH') && !label) return false;
    const newId = method === 'POST' ? crypto.randomUUID() : '';
    setDraft((prev) => {
      if (!prev) return prev;
      const rows = prev[field];
      const nextRows =
        method === 'POST'
          ? [...rows, { id: newId, label: label! }]
          : method === 'DELETE'
            ? rows.filter(({ id }) => id !== key)
            : method === 'PATCH'
              ? rows.map((row) =>
                  row.id === key ? { ...row, label: label! } : row,
                )
              : (values?.orderedIds ?? []).flatMap((id) =>
                  rows.filter((row) => row.id === id),
                );
      return { ...prev, [field]: nextRows };
    });
    return true;
  };
  async function create(another: boolean) {
    if (saving.current || !draft || !detail) return;
    if (!draft.fields.title.trim() || !draft.fields.projectId) {
      setError('Enter a title and select a Project.');
      return;
    }
    saving.current = true;
    setBusy(true);
    setError('');
    const { userStory, bug, ...fields } = draft.fields;
    try {
      const item = await api<WorkItemDetail>(
        '/api/work-items?tz=' + encodeURIComponent(timeZone),
        undefined,
        'POST',
        {
          ...fields,
          title: fields.title.trim(),
          tagNames: draft.tags.map(({ name }) => name),
          ...(detail.layout === 'full_story' && { userStory }),
          ...(detail.itemType === 'story' && {
            acceptanceCriteria: draft.criteria.map(({ label }) => label),
          }),
          ...(detail.itemType === 'bug' && {
            bug: { ...bug, reproSteps: draft.steps.map(({ label }) => label) },
          }),
        },
      );
      if (another) {
        setDraft(
          blankDraft(
            fields.teamId,
            fields.projectId,
            fields.categoryId,
            fields.teamId === initialTeam && fields.projectId === projectId
              ? featureId
              : undefined,
            fields.teamId === initialTeam ? piId : undefined,
          ),
        );
        setDraftNumber((number) => number + 1);
        setCreatedKey(item.workItemKey);
      }
      created(item, another);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not create the work item.',
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const cancel = () => {
    if (!saving.current) close();
  };
  if (!editing)
    return (
      <MutationDialog
        title="New work item"
        busy={false}
        close={cancel}
        className={styles.actionDialog}
      >
        {!current && !error && (
          <p role="status">Loading development categories…</p>
        )}
        {registry &&
          !trainId &&
          registry.trains.filter(
            ({ recordStatus }) => recordStatus === 'active',
          ).length > 1 && (
            <WorkItemSelect
              label="ART"
              variant="field"
              value={art?.id ?? ''}
              disabled={false}
              options={registry.trains.filter(
                ({ recordStatus }) => recordStatus === 'active',
              )}
              onChange={(id) => {
                if (id !== art?.id) {
                  setScope(id);
                  setCategory('');
                  setDraft(undefined);
                  setError('');
                }
              }}
            />
          )}
        {current &&
          (!art || categories.length === 0 || activeTeams.length === 0) && (
            <p>
              {art
                ? 'This ART needs an active Team and a development category.'
                : 'Create an active ART to add work items.'}{' '}
              <Link
                href={
                  art && !categories.length
                    ? '/settings/art/work-categories'
                    : settings
                }
              >
                Open Settings
              </Link>
            </p>
          )}
        {categories.length > 0 && (
          <fieldset className={styles.categoryChoices}>
            <legend>Development</legend>
            {categories.map((row) => {
              const type = deriveWorkItemTypeFromCategory(row);
              return (
                <label
                  key={row.id}
                  data-tip={
                    type === 'bug' ? 'Bug workflow' : 'Delivery workflow'
                  }
                >
                  <input
                    type="radio"
                    name="category"
                    checked={category?.id === row.id}
                    onChange={() => setCategory(row.id)}
                  />
                  <span
                    aria-hidden="true"
                    className={styles.categorySwatch}
                    style={{ background: row.color }}
                  />
                  <span>{row.name}</span>
                  <small>
                    {layouts[deriveWorkItemLayout(type, row.semanticRole)]}
                  </small>
                  {category?.id === row.id && (
                    <KumikoIcon name="check" size={14} />
                  )}
                </label>
              );
            })}
          </fieldset>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <footer className={styles.dialogFooter}>
          <button type="button" className={styles.quiet} onClick={cancel}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.primary}
            onClick={next}
            disabled={!category || !activeTeams.length}
          >
            Next
          </button>
        </footer>
      </MutationDialog>
    );

  return createPortal(
    <MutationDialog
      title="New work item details"
      busy={busy}
      close={cancel}
      className={styles.createDialog}
    >
      {detail ? (
        <WorkItemDetailView
          key={draftNumber}
          detail={detail}
          mode="modal"
          busy={busy}
          error={error}
          patch={patch}
          write={write}
          transition={() => Promise.resolve(false)}
          draft={{
            teams: activeTeams,
            selectTeam: (id) => {
              if (id === teamId) return;
              setError('');
              setDraft(
                (previous) =>
                  previous && {
                    ...previous,
                    fields: {
                      ...previous.fields,
                      teamId: id,
                      ownerId: null,
                      featureId: null,
                      sprintId: null,
                      milestoneId: null,
                    },
                  },
              );
            },
          }}
        />
      ) : (
        <div className={styles.loadState}>
          {error ? (
            <p role="alert">{error}</p>
          ) : (
            <p role="status">Loading Team templates…</p>
          )}
        </div>
      )}
      <footer className={`${styles.dialogFooter} ${styles.createFooter}`}>
        {createdKey && <span role="status">{createdKey} created.</span>}
        <button
          type="button"
          className={styles.accent}
          disabled={busy}
          onClick={() => {
            setEditing(false);
            setError('');
          }}
        >
          ← Change type
        </button>
        <button
          type="button"
          className={styles.quiet}
          disabled={busy}
          onClick={cancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className={styles.quiet}
          disabled={busy || !detail}
          onClick={() => void create(true)}
        >
          Create and add another
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={busy || !detail}
          onClick={() => void create(false)}
        >
          Create
        </button>
      </footer>
    </MutationDialog>,
    document.body,
  );
}
