'use client';

import { useEffect, useState } from 'react';
import type { RegistryView } from '@/domain/registry/read-models';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { deriveWorkItemTypeFromCategory } from '@/domain/work-items/layout';
import { api, ApiRequestError } from '../organization/controls';
import { AffectedBriefItems } from '../pi-brief/BriefImpact';
import { WorkItemSelect } from '../registry/WorkItemPickers';
import {
  readDevelopmentCategories,
  WorkItemActionForm,
  workItemPath,
  type ActionDialogProps,
  type DevelopmentCategory,
} from './WorkItemActionForm';
import styles from './work-items.module.css';

export function MoveTeamDialog({
  detail,
  clockQuery,
  close,
  saved,
}: ActionDialogProps) {
  const [current, setCurrent] = useState(detail);
  const [targetTrainId, setTrain] = useState(detail.trainId);
  const [targetTeamId, setTeam] = useState('');
  const [targetProjectId, setProject] = useState('');
  const [targetCategoryId, setCategory] = useState('');
  const [result, setResult] = useState<{
    id: string;
    registry?: RegistryView;
    categories?: DevelopmentCategory[];
    error?: string;
  }>();
  const [trains, setTrains] = useState<RegistryView['trains']>([]);
  const [attempt, retry] = useState(0);
  const [readRequired, setReadRequired] = useState(false);
  const cross = targetTrainId !== current.trainId;
  useEffect(() => {
    const controller = new AbortController();
    const registry = api<RegistryView>(
      `/api/registry?trainId=${targetTrainId}`,
      controller.signal,
    );
    Promise.all([
      registry,
      cross
        ? readDevelopmentCategories(targetTrainId, controller.signal)
        : Promise.resolve([]),
    ]).then(
      ([view, categories]) => {
        if (controller.signal.aborted) return;
        setTrains(view.trains);
        setResult({
          id: targetTrainId,
          registry: view,
          categories: categories.filter(
            (row) => deriveWorkItemTypeFromCategory(row) === current.itemType,
          ),
        });
      },
      (cause: Error) => {
        if (!controller.signal.aborted)
          setResult({ id: targetTrainId, error: cause.message });
      },
    );
    return () => controller.abort();
  }, [current.itemType, cross, targetTrainId, attempt]);
  const scoped = result?.id === targetTrainId ? result : undefined;
  const teams = (scoped?.registry?.teams ?? []).filter(
    ({ id, recordStatus }) =>
      id !== current.teamId && recordStatus === 'active',
  );
  const next = teams.find(({ id }) => id === targetTeamId);
  const projects = scoped?.registry?.projects ?? [];
  const categories = scoped?.categories ?? [];
  const issue =
    scoped?.error ??
    (!scoped
      ? undefined
      : !teams.length
        ? 'This ART has no eligible destination Team.'
        : cross && (!projects.length || !categories.length)
          ? 'This ART needs an active Project and a compatible development category.'
          : undefined);
  async function refreshPreview() {
    const latest = await api<WorkItemDetail>(
      workItemPath(detail.id) + clockQuery,
    );
    setCurrent(latest);
    retry((value) => value + 1);
    setReadRequired(false);
  }
  return (
    <WorkItemActionForm
      title="Move to another team"
      label="Move"
      close={close}
      issue={issue}
      disabled={
        readRequired ||
        !next ||
        Boolean(issue) ||
        (cross &&
          (!projects.some(({ id }) => id === targetProjectId) ||
            !categories.some(({ id }) => id === targetCategoryId)))
      }
      submit={async () => {
        try {
          saved(
            await api<WorkItemDetail>(
              workItemPath(detail.id) + '/move-team' + clockQuery,
              undefined,
              'POST',
              {
                targetTrainId,
                targetTeamId,
                expectedMutationVersion: current.mutationVersion,
                expectedAffectedRiskIds:
                  current.affectedRiskLinksOnTeamMove.map((r) => r.riskId),
                ...(cross ? { targetProjectId, targetCategoryId } : {}),
              },
            ),
          );
        } catch (cause) {
          if (cause instanceof ApiRequestError && cause.status === 409) {
            setReadRequired(true);
            try {
              await refreshPreview();
            } catch {
              throw new Error(
                'The move could not be refreshed. Refresh the preview before trying again.',
              );
            }
            throw new Error(
              `${cause.message} Review the refreshed preview before confirming again.`,
            );
          }
          throw cause;
        }
      }}
    >
      <div className={styles.moveScope}>
        <WorkItemSelect
          label="ART"
          variant="field"
          value={targetTrainId}
          disabled={false}
          options={trains.filter(
            ({ id, recordStatus }) =>
              recordStatus === 'active' || id === current.trainId,
          )}
          onChange={(id) => {
            if (id !== targetTrainId) {
              setTrain(id);
              setResult(undefined);
              setTeam('');
              setProject('');
              setCategory('');
            }
          }}
        />
        <WorkItemSelect
          label="Team"
          variant="field"
          value={targetTeamId}
          disabled={!teams.length}
          options={teams}
          onChange={setTeam}
        />
      </div>
      {!scoped && <p role="status">Loading destination options…</p>}
      {cross && (
        <>
          <WorkItemSelect
            label="Project"
            variant="field"
            value={targetProjectId}
            disabled={!projects.length}
            options={projects}
            onChange={setProject}
          />
          <WorkItemSelect
            label="Category"
            variant="field"
            value={targetCategoryId}
            disabled={!categories.length}
            options={categories}
            onChange={setCategory}
          />
        </>
      )}
      <ul>
        <li>
          {next
            ? `Moves to ${next.name} without PI or Sprint scheduling.`
            : 'The item moves without PI or Sprint scheduling.'}
        </li>
        <li>
          Clears Feature{current.featureName ? ` (${current.featureName})` : ''}
          , Owner{current.ownerName ? ` (${current.ownerName})` : ''}, and
          Milestone
          {current.milestoneId
            ? ` (${current.pickerOptions.milestones.find(({ id }) => id === current.milestoneId)?.name ?? 'selected'})`
            : ''}
          .
        </li>
        {(current.piName || current.sprintName) && (
          <li>
            Clears{' '}
            {[current.piName, current.sprintName].filter(Boolean).join(' · ')}.
          </li>
        )}
        <li>Checklists, tags, discussion, and History move with the item.</li>
      </ul>
      <AffectedBriefItems risks={current.affectedRiskLinksOnTeamMove} />
      {readRequired && (
        <button
          type="button"
          className={styles.quiet}
          onClick={() =>
            void refreshPreview().catch(() => setReadRequired(true))
          }
        >
          Refresh preview
        </button>
      )}
    </WorkItemActionForm>
  );
}
