import { and, eq, or, inArray, sql, type SQL } from 'drizzle-orm';
import {
  workItems as w,
  teams,
  trains,
  workflowStates,
  features,
  iterations,
  workItemDependencies as edges,
  externalDependencies as ext,
  workItemExternalDependencies as links,
  boardPlacements,
  riskLinks,
  risks,
} from '@/persistence/schema';
import {
  isWorkItemInTeamPi,
  type PiBriefDependencyItem,
} from '@/domain/pi-brief';
import type { OrganizationTransaction as Tx } from '../organization/errors';
import { computeTeamIterationSchedule } from '@/domain/organization/cadence';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import {
  EXTERNAL_DEPENDENCIES_LANE as lane,
  autoPlaceCardsInLane,
  computeLaneMinHeightPx,
  computeEffectiveLaneHeightPx,
  toBoardX,
  CARD_WIDTH,
  SPRINT_COL_WIDTH,
  type TeamPiBoardView,
  type PiBoardWorkItemCard,
} from '@/domain/pi-board';
import {
  classifyInternalDependency,
  classifyFeatureDependency,
  formatDependencyDisplayName,
  evaluateInternalDependencyTiming,
  evaluateExternalSprintTiming,
  evaluateExternalCalendarStatus,
  evaluateExternalBriefStatus,
  type LinkedRisk,
  evaluateDependencyPlanChecks,
  mergeBoardPlanChecks,
  resolveMirrorSprintIndex,
  type WorkItemDependenciesView,
  type FeatureDependenciesView,
  type PiBoardCrossTeamMirrorCard,
  type PiBoardExternalTrackerCard,
  type LoadPlanCheckIssue,
} from '@/domain/dependencies';

export async function readEndpoints(
  tx: Tx,
  scope: SQL,
  limit?: number,
  priority?: SQL,
) {
  const query = tx
    .select({
      id: w.id,
      workItemKey: w.workItemKey,
      title: w.title,
      itemType: w.itemType,
      projectId: w.projectId,
      teamId: w.teamId,
      teamName: teams.name,
      trainId: w.trainId,
      trainName: trains.name,
      featureId: w.featureId,
      featureKey: features.featureKey,
      featureName: features.name,
      featureColorToken: features.colorToken,
      piId: w.piId,
      featurePiId: features.piId,
      isRemoved: w.isRemoved,
      stateName: workflowStates.name,
      stateColor: workflowStates.color,
      stateType: workflowStates.stateType,
      iteration: iterations,
      offset: teams.sprintOffsetWorkdays,
    })
    .from(w)
    .innerJoin(teams, eq(w.teamId, teams.id))
    .innerJoin(trains, eq(w.trainId, trains.id))
    .leftJoin(workflowStates, eq(w.stateId, workflowStates.id))
    .leftJoin(features, eq(w.featureId, features.id))
    .leftJoin(iterations, eq(w.sprintId, iterations.id))
    .where(scope)
    // Shorter keys first, so WI-94 comes before WI-102.
    .orderBy(
      ...(priority ? [priority] : []),
      sql`length(${w.workItemKey})`,
      w.workItemKey,
    );
  const rows = await (limit ? query.limit(limit) : query);
  return rows.map(
    ({ iteration, offset, stateName, stateColor, stateType, ...item }) => {
      const sprint =
        iteration && iteration.recordStatus === 'active'
          ? computeTeamIterationSchedule(iteration, item.teamId, offset)
          : null;
      return {
        ...item,
        stateName: stateName ?? 'Removed',
        stateColor: stateColor ?? '#67635C',
        isDone: stateType === 'done',
        sprint,
        sprintId: sprint?.iterationId ?? null,
        sprintName: sprint?.name ?? null,
      };
    },
  );
}
type Endpoint = Awaited<ReturnType<typeof readEndpoints>>[number];
function brief({ id, workItemKey, title }: Endpoint) {
  return { id, workItemKey, title };
}
function featureItem(item: Endpoint) {
  return {
    ...brief(item),
    teamName: item.teamName,
    sprintName: item.sprintName,
    featureKey: item.featureKey,
    isDone: item.isDone,
  };
}
export function describeEdge(
  edge: typeof edges.$inferSelect,
  from: Endpoint,
  to: Endpoint,
) {
  return {
    dependencyId: edge.id,
    name: edge.name,
    note: edge.note,
    displayName: formatDependencyDisplayName(
      edge.name,
      from.workItemKey,
      from.title,
    ),
    scope: classifyInternalDependency(from, to),
    timingStatus: evaluateInternalDependencyTiming(from, to),
  } as const;
}

async function readRelationships(tx: Tx, ids: string[], includeRisks = true) {
  const internal = await tx
    .select()
    .from(edges)
    .where(
      or(inArray(edges.fromWorkItemId, ids), inArray(edges.toWorkItemId, ids)),
    )
    .orderBy(edges.id);
  const external = await tx
    .select({
      workItemId: links.workItemId,
      external: ext,
      iteration: iterations,
      linkedWorkItemCount: sql<number>`(select count(*)::int from work_item_external_dependencies l where l.external_dependency_id = ${ext.id})`,
    })
    .from(links)
    .innerJoin(ext, eq(links.externalDependencyId, ext.id))
    .leftJoin(iterations, eq(ext.landingSprintId, iterations.id))
    .where(inArray(links.workItemId, ids))
    .orderBy(ext.id, links.workItemId);
  const needed = new Set(
    internal.flatMap((e) => [e.fromWorkItemId, e.toWorkItemId]),
  );
  for (const link of external) needed.add(link.workItemId);
  const endpoints = await readEndpoints(tx, inArray(w.id, [...needed]));
  const byId = new Map(endpoints.map((i) => [i.id, i]));
  const riskMap = new Map<string, LinkedRisk[]>();
  if (includeRisks && (internal.length || external.length)) {
    const rows = await tx
      .select({
        type: riskLinks.targetType,
        target: riskLinks.targetId,
        id: risks.id,
        riskKey: risks.riskKey,
        title: risks.title,
      })
      .from(riskLinks)
      .innerJoin(risks, eq(risks.id, riskLinks.riskId))
      .where(
        or(
          internal.length
            ? and(
                eq(riskLinks.targetType, 'internal_dependency'),
                inArray(
                  riskLinks.targetId,
                  internal.map((e) => e.id),
                ),
              )
            : undefined,
          external.length
            ? and(
                eq(riskLinks.targetType, 'external_dependency'),
                inArray(riskLinks.targetId, [
                  ...new Set(external.map((e) => e.external.id)),
                ]),
              )
            : undefined,
        ),
      )
      .orderBy(risks.id);
    for (const { type, target, ...risk } of rows) {
      const key = type + ':' + target;
      const list = riskMap.get(key) ?? [];
      list.push(risk);
      riskMap.set(key, list);
    }
  }
  return {
    internal: internal.map((edge) => ({
      edge,
      linkedRisks: riskMap.get('internal_dependency:' + edge.id) ?? [],
      from: byId.get(edge.fromWorkItemId)!,
      to: byId.get(edge.toWorkItemId)!,
    })),
    external: external.map(
      ({ workItemId, external, iteration, linkedWorkItemCount }) => {
        const landingSprint =
          iteration?.recordStatus === 'active'
            ? computeTeamIterationSchedule(iteration, null, 0)
            : null;
        const consumer = byId.get(workItemId)!;
        const {
          id,
          title,
          provider,
          status,
          expectedDate,
          landingSprintId,
          contact,
          note,
          mutationVersion,
        } = external;
        const summary = {
          externalDependencyId: id,
          direction: external.direction,
          landingSprintManual: external.landingSprintManual,
          lastArrivedAt: external.lastArrivedAt,
          linkedRisks: riskMap.get('external_dependency:' + id) ?? [],
          title,
          provider,
          status,
          expectedDate,
          landingSprintName: iteration?.name ?? null,
        };
        return {
          consumer,
          external: { ...external, landingSprint },
          summary,
          detail: {
            ...summary,
            landingSprintId,
            contact,
            note,
            mutationVersion,
          },
          linkedWorkItemCount,
        };
      },
    ),
  };
}

export async function readWorkItemDependenciesInTx(
  tx: Tx,
  id: string,
  today: string,
) {
  const view: WorkItemDependenciesView = {
    predecessors: [],
    successors: [],
    external: [],
  };
  const { internal, external } = await readRelationships(tx, [id]);
  for (const { edge, from, to, linkedRisks } of internal) {
    const other = from.id === id ? to : from;
    const {
      teamId,
      teamName,
      trainId,
      trainName,
      sprintId,
      sprintName,
      stateName,
      stateColor,
      isRemoved,
    } = other;
    view[from.id === id ? 'successors' : 'predecessors'].push({
      ...describeEdge(edge, from, to),
      linkedRisks,
      workItem: {
        ...brief(other),
        isDone: other.isDone,
        teamId,
        teamName,
        trainId,
        trainName,
        sprintId,
        sprintName,
        stateName,
        stateColor,
        isRemoved,
      },
    });
  }
  for (const { consumer, external: e, detail, linkedWorkItemCount } of external)
    view.external.push({
      ...detail,
      trainId: e.trainId,
      linkedWorkItemCount,
      calendarStatus: evaluateExternalCalendarStatus(e, today),
      sprintTimingStatus: evaluateExternalSprintTiming(e, consumer),
    });
  return view;
}

export async function readFeatureDependenciesInTx(
  tx: Tx,
  featureId: string,
  today: string,
) {
  const view: FeatureDependenciesView = {
    internal: [],
    incoming: [],
    outgoing: [],
    external: [],
  };
  const children = await tx
    .select({ id: w.id })
    .from(w)
    .where(eq(w.featureId, featureId));
  const { internal, external } = await readRelationships(
    tx,
    children.map((c) => c.id),
  );
  for (const { edge, from, to, linkedRisks } of internal) {
    const group = classifyFeatureDependency(featureId, { from, to });
    if (!group || group === 'external') continue;
    const { dependencyId, displayName, timingStatus } = describeEdge(
      edge,
      from,
      to,
    );
    view[group].push({
      dependencyId,
      linkedRisks,
      displayName,
      timingStatus,
      fromWorkItem: featureItem(from),
      toWorkItem: featureItem(to),
    });
  }
  for (const { consumer, external: e, summary } of external) {
    if (!classifyFeatureDependency(featureId, { consumingWorkItem: consumer }))
      continue;
    view.external.push({
      trainId: e.trainId,
      ...summary,
      consumingWorkItem: {
        ...brief(consumer),
        sprintName: consumer.sprintName,
      },
      calendarStatus: evaluateExternalCalendarStatus(e, today),
      sprintTimingStatus: evaluateExternalSprintTiming(e, consumer),
    });
  }
  return view;
}

export async function readTeamPiBriefDependenciesInTx(
  tx: Tx,
  teamId: string,
  piId: string,
  today: string,
): Promise<PiBriefDependencyItem[]> {
  const local = await tx
    .select({ id: w.id })
    .from(w)
    .where(and(eq(w.teamId, teamId), eq(w.isRemoved, false)));
  const { internal, external } = await readRelationships(
    tx,
    local.map((i) => i.id),
    false,
  );
  const rows: PiBriefDependencyItem[] = [];
  for (const { edge, from, to } of internal) {
    if (from.teamId === to.teamId || from.isRemoved || to.isRemoved) continue;
    const incoming = to.teamId === teamId;
    const item = incoming ? to : from;
    if (!isWorkItemInTeamPi(item, teamId, piId)) continue;
    const { displayName, timingStatus } = describeEdge(edge, from, to);
    const [statusLabel, statusTone] = (
      {
        on_time: ['On time', 'green'],
        same_sprint: ['Same Sprint', 'amber'],
        late: [`Late · ${from.sprintName}`, 'red'],
        not_evaluable: ['Not evaluable', 'muted'],
      } as const
    )[timingStatus];
    rows.push({
      kind: 'internal',
      dependencyId: edge.id,
      trainId: item.trainId,
      direction: incoming ? 'in' : 'out',
      displayName,
      workItem: brief(item),
      counterpartLabel: incoming ? from.teamName : to.teamName,
      targetSprintName: to.sprintName,
      landingSprintName: null,
      expectedDate: null,
      sprintTimingStatus: timingStatus,
      calendarStatus: null,
      statusKind: timingStatus,
      statusLabel,
      statusTone,
      statusTooltip: null,
      predecessorIsDone: from.isDone,
    });
  }
  for (const { external: e, consumer } of external) {
    if (!isWorkItemInTeamPi(consumer, teamId, piId)) continue;
    rows.push({
      kind: 'external',
      dependencyId: e.id,
      trainId: e.trainId,
      direction: e.direction === 'predecessor' ? 'in' : 'out',
      displayName: e.title,
      workItem: brief(consumer),
      counterpartLabel: e.provider,
      predecessorIsDone: false,
      ...evaluateExternalBriefStatus(e, consumer, today),
    });
  }
  return rows;
}

function badge(
  card: PiBoardWorkItemCard,
  kind: 'external' | 'cross_team',
  label: string,
) {
  if (card.crossTeamBadge) card.crossTeamBadge.count++;
  else card.crossTeamBadge = { kind, label, count: 1 };
}

export async function readTeamPiBoardDependenciesInTx(
  tx: Tx,
  board: TeamPiBoardView,
  placements: Map<string, typeof boardPlacements.$inferSelect>,
  savedHeightPx: number | null,
  loads: LoadPlanCheckIssue[],
) {
  const teamItems = await tx
    .select({ id: w.id })
    .from(w)
    .where(eq(w.teamId, board.team.id));
  const { internal, external } = await readRelationships(
    tx,
    teamItems.map((i) => i.id),
  );
  const cards = new Map(board.workItems.map((c) => [c.id, c]));
  const mirrors = new Map<string, PiBoardCrossTeamMirrorCard>();
  const trackers = new Map<string, PiBoardExternalTrackerCard>();
  const position = () => ({
    visualLaneKey: lane,
    xPx: 0,
    yPx: 0,
    boardXPx: 0,
    isAutoPlaced: true,
  });
  const targets = new Map<string, Endpoint & { sprintIndex: number }>();
  for (const { edge, from, to } of internal) {
    const target = cards.get(to.id);
    if (!target || from.isRemoved || to.isRemoved) continue;
    targets.set(to.id, { ...to, sprintIndex: target.sprintIndex });
    const remote = from.teamId !== board.team.id;
    if (remote) {
      badge(target, 'cross_team', from.teamName);
      const sprintIndex = resolveMirrorSprintIndex(
        from.sprint,
        board.sprints,
        from.trainId === board.team.trainId,
      );
      if (sprintIndex === null || !from.sprint) continue;
      let mirror = mirrors.get(from.id);
      if (!mirror) {
        mirror = {
          ...brief(from),
          sourceWorkItemId: from.id,
          sourceTeamId: from.teamId,
          sourceTeamName: from.teamName,
          sourceTrainId: from.trainId,
          sourceSprintId: from.sprint.iterationId,
          sourceSprintName: from.sprint.name,
          sprintIndex,
          consumingWorkItems: [],
          placement: position(),
        };
        mirrors.set(from.id, mirror);
      }
      mirror.consumingWorkItems.push(brief(to));
    } else if (!cards.has(from.id)) continue;
    const { scope, timingStatus } = describeEdge(edge, from, to);
    const same = scope === 'same_feature';
    board.dependencyLines.push({
      id: edge.id,
      dependencyId: edge.id,
      kind: 'internal',
      fromNodeType: remote ? 'cross_team_mirror' : 'work_item',
      fromNodeId: from.id,
      toNodeId: to.id,
      toNodeType: 'work_item',
      toWorkItemId: to.id,
      featureId: same ? to.featureId : null,
      featureSwatchColor:
        same && target.featureColorToken
          ? getFeaturePastel(target.featureColorToken).swatch
          : null,
      style:
        timingStatus === 'late'
          ? 'late'
          : same
            ? 'same_feature'
            : 'cross_scope',
      timingStatus,
    });
  }
  for (const { external: e, consumer, detail } of external) {
    if (consumer.isRemoved) continue;
    const target = cards.get(consumer.id);
    if (target) {
      targets.set(consumer.id, {
        ...consumer,
        sprintIndex: target.sprintIndex,
      });
      badge(target, 'external', e.provider);
    }
    const sprintIndex = board.sprints.findIndex(
      (s) => s.iterationId === e.landingSprintId,
    );
    if (e.trainId !== board.team.trainId || sprintIndex < 0 || !e.landingSprint)
      continue;
    let tracker = trackers.get(e.id);
    if (!tracker) {
      tracker = {
        ...detail,
        id: e.id,
        landingSprintId: e.landingSprint.iterationId,
        landingSprintName: e.landingSprint.name,
        sprintIndex,
        consumingWorkItems: [],
        placement: position(),
      };
      trackers.set(e.id, tracker);
    }
    tracker.consumingWorkItems.push(brief(consumer));
    if (!target) continue;
    const timingStatus = evaluateExternalSprintTiming(e, consumer);
    const outgoing = e.direction === 'successor';
    const toNodeId = outgoing ? e.id : consumer.id;
    board.dependencyLines.push({
      id: e.id + ':' + consumer.id,
      kind: 'external',
      dependencyId: e.id,
      fromNodeType: outgoing ? 'work_item' : 'external_dependency',
      fromNodeId: outgoing ? consumer.id : e.id,
      toNodeType: outgoing ? 'external_dependency' : 'work_item',
      toNodeId,
      ...(!outgoing && { toWorkItemId: consumer.id }),
      featureId: null,
      featureSwatchColor: null,
      style: timingStatus === 'late' ? 'late' : 'cross_scope',
      timingStatus,
    });
  }
  // Checks include off-board predecessors and retained links after an ART transfer.
  const issues = evaluateDependencyPlanChecks(
    [...targets.values()],
    internal.map(({ edge, from }) => ({ ...edge, predecessor: from })),
    external.map(({ consumer, external }) => ({
      external,
      workItemId: consumer.id,
    })),
  );
  for (const issue of issues)
    cards.get(issue.targetWorkItemId)!.planIssueTooltips.push(issue.message);
  board.planChecks = mergeBoardPlanChecks(issues, loads);
  board.crossTeamMirrors = [...mirrors.values()];
  board.externalTrackers = [...trackers.values()];
  const subjects = [...board.crossTeamMirrors, ...board.externalTrackers];
  // Previously moved mirrors can have the exact same saved slot as another card.
  const occupied = new Set<string>();
  const placed = autoPlaceCardsInLane(
    subjects.map((card) => {
      const id =
        ('sourceWorkItemId' in card
          ? 'cross_team_mirror:'
          : 'external_dependency:') + card.id;
      const saved = placements.get(id);
      const slot = saved && `${card.sprintIndex}:${saved.xPx}:${saved.yPx}`;
      const placement =
        saved &&
        slot &&
        !occupied.has(slot) &&
        saved.visualLaneKey === lane &&
        saved.xPx >= 0 &&
        saved.xPx <= SPRINT_COL_WIDTH - CARD_WIDTH
          ? saved
          : null;
      if (placement && slot) occupied.add(slot);
      card.placement.isAutoPlaced = !placement;
      return { id, sprintIndex: card.sprintIndex, placement };
    }),
    board.sprints.length,
  );
  placed.forEach(({ xPx, yPx, sprintIndex }, i) =>
    Object.assign(subjects[i]!.placement, {
      xPx,
      yPx,
      boardXPx: toBoardX(sprintIndex, xPx),
    }),
  );
  const minHeightPx = computeLaneMinHeightPx(placed, 200);
  board.lanes.push({
    laneKey: lane,
    projectId: null,
    isFallbackBufferLane: false,
    isExternalDependenciesLane: true,
    name: 'External dependencies',
    color: '#786446',
    minHeightPx,
    savedHeightPx,
    effectiveHeightPx: computeEffectiveLaneHeightPx(savedHeightPx, minHeightPx),
  });
}
