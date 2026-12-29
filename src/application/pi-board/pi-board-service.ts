import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { readTeamPiBoardDependenciesInTx } from '../dependencies/dependency-read-service';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  boardInstances,
  boardPlacements,
  boardLaneLayouts,
  buffers,
  categories,
  features,
  members,
  memberTeamAssignments,
  projects,
  workItems,
  workflowStates,
} from '@/persistence/schema';
import {
  autoPlaceCardsInLane,
  classifyBoardGeometryX,
  computeEffectiveLaneHeightPx,
  computeLaneMinHeightPx,
  DropBoardWorkItemSchema,
  evaluateBoardPlanChecks,
  GetPiBoardQuerySchema,
  isWorkItemPlacementValid,
  SaveBoardPlacementSchema,
  SaveLaneHeightSchema,
  TEAM_BUFFERS_LANE,
  EXTERNAL_DEPENDENCIES_LANE,
  isBufferEligibleLane,
  toBoardX,
  type TeamPiBoardView,
  type PiBoardFeatureBar,
  type PiBoardLane,
  type PiBoardWorkItemCard,
  type PiBoardBufferCard,
  type DropBoardWorkItemResult,
} from '@/domain/pi-board';
import {
  computeFeatureProgress,
  deriveFeatureSprintSpan,
  deriveFeatureStatus,
} from '@/domain/registry/feature-rollup';
import { calculateTeamPiCapacity } from '@/domain/capacity/engine';
import { readTeamPiCapacityInput } from '../capacity/capacity-service';
import {
  ConflictError,
  ValidationError,
  requireRecord,
  requireActive,
  validate,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import { assignmentAt } from '../organization/organization-service';
import {
  applySprintChangeInTx,
  resolveOperatorToday,
} from '../backlog/sprint-change';
import {
  lockWorkItem,
  updateLockedItem,
  workItemWrite,
  type WorkItemOptions,
} from '../work-items/work-item-store';
import {
  getOrCreateBoardInstance,
  invalidateWorkItemBoardPlacementsInTx,
  materializeUnplacedBoardSubjectsInTx,
  upsertBoardPlacement,
  upsertLaneLayout,
} from './placement-store';

type Scope = {
  teamId: string;
  piId: string;
  view?: TeamPiBoardView['view'];
  tz?: string;
};
const viewType = (view: TeamPiBoardView['view']) =>
  view === 'stories' ? 'team_pi_stories' : 'team_pi_features';
const person = {
  id: members.id,
  fullName: members.fullName,
  initials: members.initials,
  avatarColor: members.avatarColor,
};
export async function readTeamPiBoard(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const query = validate(GetPiBoardQuerySchema, input);
  return db.transaction(
    async (tx) => (await readBoardInTx(tx, query, options)).board,
    {
      accessMode: 'read only',
    },
  );
}

export async function readBoardInTx(
  tx: Tx,
  { teamId, piId, view = 'stories', tz }: Scope,
  options: WorkItemOptions = {},
  initialLane?: { bufferId: string; laneKey: string },
) {
  const { today, timeZone } = await resolveOperatorToday(
    tx,
    tz ?? options.tz,
    options,
  );
  const input = await readTeamPiCapacityInput(tx, { teamId, piId }, today);
  const { team, pi } = input;
  requireActive(team, 'Team');
  requireActive(pi, 'PI');
  requireActive({ recordStatus: team.trainRecordStatus }, 'ART');
  const capacity = calculateTeamPiCapacity(input);
  const sprints = await Promise.all(
    capacity.iterations.map(async (s) => ({
      iterationId: s.iterationId,
      name: s.name,
      kind: s.kind,
      scheduledStartDate: s.scheduledStartDate,
      scheduledEndDate: s.scheduledEndDate,
      isCurrent: s.isCurrent,
      isEnded: s.scheduledEndDate < today,
      isStarted:
        (await options.isSprintStarted?.(tx, teamId, s.iterationId)) ?? false,
      ...input.breakdownByIteration.get(s.iterationId)!,
      forecastSp: s.forecastSpDisplay,
      load: s.load,
    })),
  );
  const indices = new Map(sprints.map((s, i) => [s.iterationId, i]));
  const [instance] = await tx
    .select()
    .from(boardInstances)
    .where(
      and(
        eq(boardInstances.teamId, teamId),
        eq(boardInstances.piId, piId),
        eq(boardInstances.viewType, viewType(view)),
      ),
    );
  const saved = instance
    ? await tx
        .select()
        .from(boardPlacements)
        .where(eq(boardPlacements.boardInstanceId, instance.id))
    : [];
  const placements = new Map(
    saved.map((p) => [p.subjectType + ':' + p.subjectId, p]),
  );
  const heights = instance
    ? await tx
        .select()
        .from(boardLaneLayouts)
        .where(eq(boardLaneLayouts.boardInstanceId, instance.id))
    : [];
  const featureRows = await tx
    .select({
      id: features.id,
      name: features.name,
      featureKey: features.featureKey,
      projectId: features.projectId,
      colorToken: features.colorToken,
      piId: features.piId,
    })
    .from(features)
    .where(eq(features.owningTeamId, teamId))
    .orderBy(asc(features.featureKey), asc(features.id));
  const featureMap = new Map(featureRows.map((f) => [f.id, f]));
  const rows = await tx
    .select({
      id: workItems.id,
      workItemKey: workItems.workItemKey,
      title: workItems.title,
      itemType: workItems.itemType,
      projectId: workItems.projectId,
      sprintId: workItems.sprintId,
      featureId: workItems.featureId,
      categoryId: workItems.categoryId,
      categoryName: categories.name,
      categoryColor: categories.color,
      sizeSp: workItems.sizeSp,
      commitmentType: workItems.commitmentType,
      stateId: workflowStates.id,
      stateName: workflowStates.name,
      stateType: workflowStates.stateType,
      slug: workflowStates.slug,
      isBlocked: workItems.isBlocked,
      blockedReason: workItems.blockedReason,
      owner: person,
      mutationVersion: workItems.mutationVersion,
      isRemoved: workItems.isRemoved,
    })
    .from(workItems)
    .innerJoin(categories, eq(categories.id, workItems.categoryId))
    .innerJoin(workflowStates, eq(workflowStates.id, workItems.stateId))
    .leftJoin(members, eq(members.id, workItems.ownerId))
    .where(
      and(
        eq(workItems.teamId, teamId),
        eq(workItems.isRemoved, false),
        or(
          inArray(workItems.sprintId, [...indices.keys()]),
          // Include unscheduled children for PI Feature roll-ups in both views.
          inArray(
            workItems.featureId,
            featureRows.filter((f) => f.piId === piId).map((f) => f.id),
          ),
        ),
      ),
    )
    .orderBy(asc(workItems.id));
  // Project participation is Team-wide, including backlog and other PIs.
  const itemProjects = tx
    .selectDistinct({ id: workItems.projectId })
    .from(workItems)
    .where(and(eq(workItems.teamId, teamId), eq(workItems.isRemoved, false)));
  const participating = await tx
    .select({ id: projects.id, name: projects.name, color: projects.color })
    .from(projects)
    .where(
      and(
        eq(projects.trainId, team.trainId),
        or(
          inArray(projects.id, itemProjects),
          inArray(
            projects.id,
            featureRows.map((f) => f.projectId),
          ),
        ),
      ),
    )
    .orderBy(asc(projects.name), asc(projects.id));
  const lanes: PiBoardLane[] = participating.map((p) => ({
    laneKey: p.id,
    projectId: p.id,
    name: p.name,
    color: p.color,
    isFallbackBufferLane: false,
    isExternalDependenciesLane: false,
    minHeightPx: 120,
    savedHeightPx: null,
    effectiveHeightPx: 120,
  }));
  const bufferRows =
    view === 'stories'
      ? await tx
          .select({
            id: buffers.id,
            teamId: buffers.teamId,
            iterationId: buffers.iterationId,
            categoryId: buffers.categoryId,
            categoryName: categories.name,
            categoryShortLabel: categories.shortLabel,
            categoryColor: categories.color,
            holder: { ...person, recordStatus: members.recordStatus },
            sizeSp: buffers.sizeSp,
            title: buffers.title,
            note: buffers.note,
            status: buffers.status,
            mutationVersion: buffers.mutationVersion,
          })
          .from(buffers)
          .innerJoin(categories, eq(categories.id, buffers.categoryId))
          .leftJoin(members, eq(members.id, buffers.holderMemberId))
          .where(
            and(
              eq(buffers.teamId, teamId),
              inArray(buffers.iterationId, [...indices.keys()]),
            ),
          )
          .orderBy(asc(buffers.id))
      : [];
  if (!lanes.length && bufferRows.length)
    lanes.push({
      laneKey: TEAM_BUFFERS_LANE,
      projectId: null,
      isFallbackBufferLane: true,
      isExternalDependenciesLane: false,
      name: 'Team buffers',
      color: '#64748B',
      minHeightPx: 120,
      savedHeightPx: null,
      effectiveHeightPx: 120,
    });
  const children = new Map<string, typeof rows>();
  for (const row of rows)
    if (row.featureId) {
      const list = children.get(row.featureId) ?? [];
      list.push(row);
      children.set(row.featureId, list);
    }
  const bars: PiBoardFeatureBar[] = [];
  let unscheduledFeatureCount = 0;
  for (const f of featureRows) {
    if (f.piId !== piId) continue;
    const items = children.get(f.id) ?? [];
    const span = deriveFeatureSprintSpan(items, sprints);
    if (!span) unscheduledFeatureCount++;
    const progress = computeFeatureProgress(items, sprints);
    const p = placements.get('feature:' + f.id);
    bars.push({
      id: f.id,
      featureKey: f.featureKey,
      name: f.name,
      projectId: f.projectId,
      colorToken: f.colorToken,
      status: deriveFeatureStatus(items),
      totalActiveSp: progress.totalSp,
      doneSp: progress.doneSp,
      inProgressSp: progress.inProgressSp,
      totalActiveStories: progress.totalStories,
      doneStories: progress.doneStories,
      startSprintIndex: span?.startSprintIndex ?? null,
      endSprintIndex: span?.endSprintIndex ?? null,
      isScheduledInPi: !!span,
      placementY:
        view === 'features' && span && p?.visualLaneKey === f.projectId
          ? p.yPx
          : null,
    });
  }
  const cards: PiBoardWorkItemCard[] = [];
  const reserves: PiBoardBufferCard[] = [];
  const bufferLanes = lanes.filter(isBufferEligibleLane);
  for (const lane of lanes) {
    const key = lane.laneKey;
    lane.savedHeightPx =
      heights.find((h) => h.laneKey === key)?.heightPx ?? null;
    if (view === 'features') {
      const visible = bars.filter(
        (f) => f.projectId === key && f.isScheduledInPi,
      );
      const occupied = visible.flatMap((f) =>
        f.placementY === null ? [] : [f.placementY],
      );
      for (const f of visible)
        if (f.placementY === null) {
          let y = 16;
          while (occupied.some((top) => Math.abs(top - y) < 80)) y += 80;
          f.placementY = y;
          occupied.push(y);
        }
      lane.minHeightPx = occupied.reduce(
        (min, y) => Math.max(min, y + 80),
        120,
      );
    } else {
      const positions = new Map<string, PiBoardWorkItemCard['placement']>();
      const subjects = [];
      for (const row of rows) {
        const { sprintId, slug, commitmentType, isRemoved, ...fields } = row;
        if (row.projectId !== key || !sprintId || isRemoved) continue;
        const sprintIndex = indices.get(sprintId);
        if (sprintIndex === undefined) continue;
        const f = row.featureId ? featureMap.get(row.featureId) : null;
        const id = 'work_item:' + row.id;
        const saved = placements.get(id);
        const card: PiBoardWorkItemCard = {
          ...fields,
          planIssueTooltips: [],
          crossTeamBadge: null,
          sprintIndex,
          sprintId,
          commitmentType:
            commitmentType === 'stretch' ? 'stretch' : 'committed',
          isClosed: slug === 'closed',
          featureKey: f?.featureKey ?? null,
          featureName: f?.name ?? null,
          featureColorToken: f?.colorToken ?? null,
          taskProgress: null,
          placement: {
            visualLaneKey: key,
            xPx: 0,
            yPx: 0,
            boardXPx: 0,
            isAutoPlaced: true,
          },
        };
        const placement =
          saved && isWorkItemPlacementValid(saved, card, sprints)
            ? { xPx: saved.xPx, yPx: saved.yPx }
            : null;
        card.placement.isAutoPlaced = !placement;
        cards.push(card);
        positions.set(id, card.placement);
        subjects.push({
          id,
          sprintIndex,
          isBlocked: row.isBlocked,
          isStretch: commitmentType === 'stretch',
          placement,
        });
      }
      for (const b of bufferRows) {
        const id = 'buffer:' + b.id;
        const saved = placements.get(id);
        const target =
          initialLane?.bufferId === b.id
            ? initialLane.laneKey
            : saved &&
                bufferLanes.some((l) => l.laneKey === saved.visualLaneKey)
              ? saved.visualLaneKey
              : bufferLanes.at(-1)!.laneKey;
        if (target !== key) continue;
        const sprintIndex = indices.get(b.iterationId)!;
        const placement =
          saved?.visualLaneKey === key &&
          classifyBoardGeometryX(
            toBoardX(sprintIndex, saved.xPx),
            sprints.length,
            'buffer',
          )?.sprintIndex === sprintIndex
            ? { xPx: saved.xPx, yPx: saved.yPx }
            : null;
        const position = {
          visualLaneKey: key,
          xPx: 0,
          yPx: 0,
          boardXPx: 0,
          isAutoPlaced: !placement,
        };
        positions.set(id, position);
        reserves.push({ ...b, sprintIndex, placement: position });
        subjects.push({ id, sprintIndex, placement });
      }
      const placed = autoPlaceCardsInLane(subjects, sprints.length);
      for (const { id, sprintIndex, xPx, yPx } of placed)
        Object.assign(positions.get(id)!, {
          xPx,
          yPx,
          boardXPx: toBoardX(sprintIndex, xPx),
        });
      lane.minHeightPx = computeLaneMinHeightPx(placed);
    }
    lane.effectiveHeightPx = computeEffectiveLaneHeightPx(
      lane.savedHeightPx,
      lane.minHeightPx,
    );
  }
  const memberRows = await tx
    .select({ ...person, recordStatus: members.recordStatus })
    .from(members)
    .innerJoin(
      memberTeamAssignments,
      eq(memberTeamAssignments.memberId, members.id),
    )
    .where(
      and(
        eq(memberTeamAssignments.teamId, teamId),
        assignmentAt(today),
        eq(members.recordStatus, 'active'),
      ),
    )
    .orderBy(asc(members.fullName), asc(members.id));
  const categoryRows = await tx
    .select({
      id: categories.id,
      name: categories.name,
      shortLabel: categories.shortLabel,
      color: categories.color,
      semanticRole: categories.semanticRole,
      recordStatus: categories.recordStatus,
    })
    .from(categories)
    .where(
      and(
        eq(categories.trainId, team.trainId),
        eq(categories.kind, 'development'),
      ),
    )
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  const loads = evaluateBoardPlanChecks(sprints);
  const board: TeamPiBoardView = {
    today,
    timeZone,
    view,
    boardInstanceId: instance?.id ?? null,
    team: {
      id: teamId,
      name: team.name,
      trainId: team.trainId,
      trainName: team.trainName,
      sprintOffsetWorkdays: team.sprintOffsetWorkdays,
    },
    pi: {
      id: piId,
      name: pi.name,
      startDate: pi.startDate,
      endDate: pi.endDate,
      lifecycleStatus: pi.lifecycleStatus,
    },
    sprints,
    lanes,
    features: bars,
    unscheduledFeatureCount,
    workItems: cards,
    buffers: reserves,
    categories: categoryRows,
    members: memberRows,
    planChecks: loads,
    crossTeamMirrors: [],
    externalTrackers: [],
    dependencyLines: [],
  };
  if (view === 'stories')
    await readTeamPiBoardDependenciesInTx(
      tx,
      board,
      placements,
      heights.find((h) => h.laneKey === EXTERNAL_DEPENDENCIES_LANE)?.heightPx ??
        null,
      loads,
    );
  return { board, placements };
}

export async function materializeBoard(
  tx: Tx,
  { board, placements: saved }: Awaited<ReturnType<typeof readBoardInTx>>,
  actor: string,
) {
  const boardInstanceId =
    board.boardInstanceId ??
    (
      await getOrCreateBoardInstance(
        tx,
        {
          teamId: board.team.id,
          piId: board.pi.id,
          trainId: board.team.trainId,
          viewType: viewType(board.view),
        },
        actor,
      )
    ).id;
  const placements =
    board.view === 'features'
      ? board.features
          .filter((f) => f.placementY !== null)
          .map((f) => ({
            subjectId: f.id,
            subjectType: 'feature' as const,
            visualLaneKey: f.projectId,
            xPx: 0,
            yPx: f.placementY!,
          }))
      : [
          ...board.workItems,
          ...board.buffers,
          ...board.crossTeamMirrors,
          ...board.externalTrackers,
        ]
          .filter((c) => c.placement.isAutoPlaced)
          .map((c) => ({
            subjectId: c.id,
            subjectType:
              'sourceWorkItemId' in c
                ? ('cross_team_mirror' as const)
                : 'externalDependencyId' in c
                  ? ('external_dependency' as const)
                  : 'workItemKey' in c
                    ? ('work_item' as const)
                    : ('buffer' as const),
            visualLaneKey: c.placement.visualLaneKey,
            xPx: c.placement.xPx,
            yPx: c.placement.yPx,
          }));
  const missing = [];
  for (const placement of placements) {
    const previous = saved.get(
      placement.subjectType + ':' + placement.subjectId,
    );
    if (!previous) {
      missing.push(placement);
    } else if (
      previous.visualLaneKey !== placement.visualLaneKey ||
      previous.xPx !== placement.xPx ||
      previous.yPx !== placement.yPx
    ) {
      // Only replace rows whose saved position was rejected during layout.
      await upsertBoardPlacement(tx, { ...placement, boardInstanceId }, actor);
    }
  }
  await materializeUnplacedBoardSubjectsInTx(
    tx,
    boardInstanceId,
    missing,
    actor,
  );
  return boardInstanceId;
}

export function requireLane(board: TeamPiBoardView, key: string) {
  const lane = board.lanes.find((l) => l.laneKey === key);
  if (!lane) throw new ConflictError('Choose a lane on this Team board.');
  return lane;
}

export async function saveBoardPlacement(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(SaveBoardPlacementSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const snapshot = await readBoardInTx(tx, data, options);
    const { board } = snapshot;
    const { subjectType, subjectId, visualLaneKey, xPx, yPx } = data;
    requireLane(board, visualLaneKey);
    if (subjectType === 'cross_team_mirror') {
      const mirror = requireRecord(
        board.crossTeamMirrors.filter((c) => c.id === subjectId),
        'Cross-team mirror',
      );
      // A foreign ART can map to a different Sprint on this board.
      if (board.sprints[mirror.sprintIndex]!.iterationId !== data.iterationId)
        throw new ConflictError(
          'Only the providing Team can change this Sprint.',
        );
    } else if (subjectType === 'external_dependency') {
      const tracker = requireRecord(
        board.externalTrackers.filter((c) => c.id === subjectId),
        'External tracker',
      );
      if (tracker.landingSprintId !== data.iterationId)
        throw new ConflictError(
          'Use move-sprint to move an external tracker to another Sprint.',
        );
    } else if (subjectType === 'feature') {
      const f = requireRecord(
        board.features.filter((f) => f.id === subjectId),
        'Feature',
      );
      if (!f.isScheduledInPi || f.projectId !== visualLaneKey)
        throw new ConflictError('Feature must stay in its Project lane.');
    } else {
      const card = requireRecord(
        (subjectType === 'buffer' ? board.buffers : board.workItems).filter(
          (c) => c.id === subjectId,
        ),
        'Card',
      );
      const valid =
        'workItemKey' in card
          ? isWorkItemPlacementValid(data, card, board.sprints)
          : classifyBoardGeometryX(
              toBoardX(card.sprintIndex, xPx),
              board.sprints.length,
              'buffer',
            )?.sprintIndex === card.sprintIndex;
      if (!valid)
        throw new ConflictError(
          'A layout change cannot change Project, Sprint or Stretch.',
        );
    }
    const boardInstanceId = await materializeBoard(tx, snapshot, actor);
    const placement = {
      boardInstanceId,
      subjectType,
      subjectId,
      visualLaneKey,
      xPx,
      yPx,
    };
    await upsertBoardPlacement(tx, placement, actor);
    return { placement };
  });
}
export async function saveLaneHeight(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const data = validate(SaveLaneHeightSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const snapshot = await readBoardInTx(tx, data, options);
    const { board } = snapshot;
    const lane = requireLane(board, data.laneKey);
    const boardInstanceId = await materializeBoard(tx, snapshot, actor);
    const laneLayout = {
      boardInstanceId,
      laneKey: data.laneKey,
      heightPx: Math.min(10000, Math.max(data.heightPx, lane.minHeightPx)),
    };
    await upsertLaneLayout(tx, laneLayout, actor);
    return { laneLayout };
  });
}
export async function dropBoardWorkItem(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
): Promise<DropBoardWorkItemResult> {
  const data = validate(DropBoardWorkItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = await lockWorkItem(tx, data.workItemId);
    if (
      item.isRemoved ||
      item.teamId !== data.teamId ||
      item.piId !== data.piId ||
      !item.sprintId ||
      item.mutationVersion !== data.expectedMutationVersion
    )
      throw new ConflictError('Work item changed. Refresh the board.');
    const snapshot = await readBoardInTx(tx, data, options);
    const { board } = snapshot;
    const card = requireRecord(
      board.workItems.filter((c) => c.id === item.id),
      'Work item',
    );
    if (card.isClosed)
      throw new ConflictError(
        'Reopen the work item before changing its Sprint.',
      );
    const { xPx, yPx, targetSprintId, action } = data;
    const index = board.sprints.findIndex(
      (s) => s.iterationId === targetSprintId,
    );
    if (index < 0)
      throw new ValidationError('Choose an active Sprint in this PI.');
    const geometry = classifyBoardGeometryX(
      toBoardX(index, xPx),
      board.sprints.length,
      'work_item',
    );
    if (action === 'make_stretch' && index === board.sprints.length - 1)
      throw new ConflictError('Stretch requires a following Sprint.');
    if (
      geometry?.sprintIndex !== index ||
      geometry.isStretch !== (action === 'make_stretch') ||
      (action === 'move' && item.sprintId === targetSprintId)
    )
      throw new ValidationError(
        'Drop coordinates must match the Sprint and action.',
      );
    const boardInstanceId = await materializeBoard(tx, snapshot, actor);
    const change = await applySprintChangeInTx(
      tx,
      item,
      targetSprintId,
      actor,
      {
        ...options,
        today: board.today,
        boardStretchAction: action === 'move' ? undefined : action,
      },
    );
    const updated = await updateLockedItem(tx, item.id, actor, change.patch);
    // Mirror coordinates are relative to the old Sprint on each consuming board.
    if (item.sprintId !== targetSprintId)
      await invalidateWorkItemBoardPlacementsInTx(tx, [item.id]);
    const placement = { visualLaneKey: item.projectId, xPx, yPx };
    await upsertBoardPlacement(
      tx,
      {
        ...placement,
        boardInstanceId,
        subjectType: 'work_item',
        subjectId: item.id,
      },
      actor,
    );
    return {
      workItem: {
        id: item.id,
        sprintId: targetSprintId,
        piId: data.piId,
        mutationVersion: updated.mutationVersion,
        commitmentType: action === 'make_stretch' ? 'stretch' : 'committed',
      },
      placement,
      advisoryWarnings: [...change.advisoryWarnings],
    };
  });
}
