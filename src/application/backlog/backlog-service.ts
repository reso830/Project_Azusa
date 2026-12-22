import { invalidateWorkItemBoardPlacementsInTx } from '../pi-board/placement-store';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  GetBacklogQuerySchema,
  MoveBacklogItemSchema,
  computeAnchoredRank,
  groupBacklogSections,
  isInBacklogSection,
  type BacklogSourceItem,
  type MoveBacklogItemResult,
  type TeamBacklogView,
} from '@/domain/backlog';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import {
  categories,
  features,
  iterations,
  members,
  memberTeamAssignments,
  pis,
  teams,
  trains,
  workflows,
  workflowStateOrder,
  workflowStates,
  workItems,
  workItemStateChanges,
} from '@/persistence/schema';
import { assignmentAt } from '../organization/organization-service';
import {
  ConflictError,
  requireRecord,
  validate,
  ValidationError,
} from '../organization/errors';
import {
  lockTeamForRanking,
  lockWorkItem,
  rebalanceTeamBacklogRanks,
  updateLockedItem,
  workItemWrite,
  type WorkItemOptions,
} from '../work-items/work-item-store';
import {
  applySprintChangeInTx,
  resolveOperatorToday,
  sprintAdvisoryWarnings,
} from './sprint-change';

export async function readTeamBacklog(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
): Promise<TeamBacklogView> {
  const query = validate(GetBacklogQuerySchema, input);
  return db.transaction(
    async (tx) => {
      const { today, timeZone } = await resolveOperatorToday(
        tx,
        query.tz,
        options,
      );
      const { team, trainName } = requireRecord(
        await tx
          .select({ team: teams, trainName: trains.name })
          .from(teams)
          .innerJoin(trains, eq(trains.id, teams.trainId))
          .where(eq(teams.id, query.teamId)),
        'Team',
      );
      const pi = query.piId
        ? requireRecord(
            await tx.select().from(pis).where(eq(pis.id, query.piId)),
            'PI',
          )
        : null;
      if (pi && pi.trainId !== team.trainId)
        throw new ValidationError('PI must belong to this ART.');
      const sprintRows = pi
        ? await tx
            .select()
            .from(iterations)
            .where(
              and(
                eq(iterations.piId, pi.id),
                eq(iterations.recordStatus, 'active'),
              ),
            )
        : [];
      const sprintViews = [];
      for (const sprint of sprintRows)
        sprintViews.push({
          ...sprint,
          isSprintStarted:
            (await options.isSprintStarted?.(tx, team.id, sprint.id)) ?? false,
        });
      const rows = await tx
        .select({
          item: workItems,
          category: categories,
          feature: features,
          owner: members,
          state: workflowStates,
          targetStateId: workflows.targetStateId,
        })
        .from(workItems)
        .innerJoin(categories, eq(categories.id, workItems.categoryId))
        .leftJoin(features, eq(features.id, workItems.featureId))
        .leftJoin(members, eq(members.id, workItems.ownerId))
        .leftJoin(workflowStates, eq(workflowStates.id, workItems.stateId))
        .leftJoin(workflows, eq(workflows.id, categories.workflowId))
        .where(
          and(
            eq(workItems.teamId, team.id),
            eq(workItems.isRemoved, false),
            eq(categories.kind, 'development'),
          ),
        )
        .orderBy(asc(workItems.backlogRank));
      const ids = rows.map(({ item }) => item.id);
      const changes = ids.length
        ? await tx
            .select({
              workItemId: workItemStateChanges.workItemId,
              changedAt: workItemStateChanges.changedAt,
            })
            .from(workItemStateChanges)
            .where(inArray(workItemStateChanges.workItemId, ids))
            .orderBy(desc(workItemStateChanges.changedAt))
        : [];
      const latestChange = new Map<string, Date>();
      for (const change of changes)
        if (!latestChange.has(change.workItemId))
          latestChange.set(change.workItemId, change.changedAt);
      const orders = await tx
        .select()
        .from(workflowStateOrder)
        .orderBy(asc(workflowStateOrder.sortOrder));
      const byWorkflow = new Map<string, string[]>();
      for (const order of orders) {
        const states = byWorkflow.get(order.workflowId) ?? [];
        states.push(order.stateId);
        byWorkflow.set(order.workflowId, states);
      }
      const items: BacklogSourceItem[] = rows.map(
        ({ item, category, feature, owner, state, targetStateId }) => ({
          ...item,
          categoryKind: category.kind,
          category: {
            id: category.id,
            name: category.name,
            color: category.color,
            semanticRole: category.semanticRole,
          },
          feature: feature && {
            id: feature.id,
            featureKey: feature.featureKey,
            name: feature.name,
            color: getFeaturePastel(feature.colorToken).swatch,
            piId: feature.piId,
          },
          owner: owner && {
            id: owner.id,
            fullName: owner.fullName,
            initials: owner.initials,
            avatarColor: owner.avatarColor,
          },
          state: state && {
            id: state.id,
            slug: state.slug,
            name: state.name,
            stateType: state.stateType,
            color: state.color,
          },
          targetStateId,
          workflowStateOrder: byWorkflow.get(category.workflowId ?? '') ?? [],
          lastStateChangedAt: latestChange.get(item.id) ?? null,
          hasFeaturePiMismatch: Boolean(
            feature && item.piId && feature.piId !== item.piId,
          ),
        }),
      );
      const grouping = {
        teamId: team.id,
        piId: pi?.id ?? null,
        sprintOffsetWorkdays: team.sprintOffsetWorkdays,
        today,
        timeZone,
        iterations: sprintViews,
        items,
      };
      const grouped = groupBacklogSections({ ...grouping, filters: query });
      const all = (
        grouped.hasActiveFilters ? groupBacklogSections(grouping) : grouped
      ).sections.flatMap(({ items }) => items);
      const featureOptions = new Map<
        string,
        TeamBacklogView['filterOptions']['features'][number]
      >();
      const ownerOptions = new Map<
        string,
        TeamBacklogView['filterOptions']['owners'][number]
      >();
      for (const item of all) {
        if (item.feature) {
          const { id, featureKey, name, color } = item.feature;
          featureOptions.set(id, { id, featureKey, name, color });
        }
        if (item.owner) ownerOptions.set(item.owner.id, item.owner);
      }
      const teamMembers = await tx
        .select({
          id: members.id,
          fullName: members.fullName,
          initials: members.initials,
          avatarColor: members.avatarColor,
        })
        .from(members)
        .innerJoin(
          memberTeamAssignments,
          eq(memberTeamAssignments.memberId, members.id),
        )
        .where(
          and(
            eq(memberTeamAssignments.teamId, team.id),
            eq(members.recordStatus, 'active'),
            assignmentAt(today),
          ),
        );
      for (const member of teamMembers) ownerOptions.set(member.id, member);
      const states = await tx
        .select({
          id: workflowStates.id,
          slug: workflowStates.slug,
          name: workflowStates.name,
          color: workflowStates.color,
        })
        .from(workflowStates)
        .orderBy(asc(workflowStates.name), asc(workflowStates.id));
      return {
        team: {
          id: team.id,
          name: team.name,
          trainId: team.trainId,
          trainName,
          sprintOffsetWorkdays: team.sprintOffsetWorkdays,
        },
        pi: pi && {
          id: pi.id,
          name: pi.name,
          startDate: pi.startDate,
          endDate: pi.endDate,
        },
        today,
        ...grouped,
        filterOptions: {
          features: [...featureOptions.values()].sort(
            (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
          ),
          owners: [...ownerOptions.values()].sort(
            (a, b) =>
              a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id),
          ),
          states,
        },
      };
    },
    { accessMode: 'read only' },
  );
}

export async function moveBacklogItem(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
): Promise<MoveBacklogItemResult> {
  const move = validate(MoveBacklogItemSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockTeamForRanking(tx, move.teamId);
    const item = await lockWorkItem(tx, move.workItemId);
    if (item.teamId !== move.teamId)
      throw new ValidationError('Work item belongs to a different Team.');
    if (item.isRemoved || item.mutationVersion !== move.expectedMutationVersion)
      throw new ConflictError(
        'Work item has changed or was removed. Refresh before retrying.',
      );
    if (move.placement.mode !== 'end') {
      const candidate = requireRecord(
        await tx
          .select({ teamId: workItems.teamId })
          .from(workItems)
          .where(eq(workItems.id, move.placement.anchorItemId)),
        'Work item',
      );
      if (candidate.teamId !== move.teamId)
        throw new ValidationError('Anchor belongs to a different Team.');
      const anchor = await lockWorkItem(tx, move.placement.anchorItemId);
      if (anchor.teamId !== move.teamId)
        throw new ValidationError('Anchor belongs to a different Team.');
      if (
        anchor.isRemoved ||
        anchor.mutationVersion !== move.placement.expectedAnchorMutationVersion
      )
        throw new ConflictError(
          'Anchor has changed or was removed. Refresh before retrying.',
        );
      const matches =
        move.targetSprintId === null
          ? isInBacklogSection(anchor, move.piId ?? null)
          : anchor.sprintId === move.targetSprintId;
      if (!matches)
        throw new ConflictError(
          'Anchor no longer belongs to the destination section.',
        );
    }
    if (item.sprintId !== move.targetSprintId && item.stateId) {
      const [state] = await tx
        .select({ slug: workflowStates.slug })
        .from(workflowStates)
        .where(eq(workflowStates.id, item.stateId));
      if (state?.slug === 'closed')
        throw new ConflictError(
          'Reopen the work item before changing its Sprint.',
        );
    }
    const clockOptions = { ...options, tz: move.tz ?? options.tz };
    const sprintChange = await applySprintChangeInTx(
      tx,
      item,
      move.targetSprintId,
      actor,
      clockOptions,
    );
    if (sprintChange.changed)
      await invalidateWorkItemBoardPlacementsInTx(tx, [item.id]);
    const computeRank = async () =>
      computeAnchoredRank(
        await tx
          .select({ id: workItems.id, backlogRank: workItems.backlogRank })
          .from(workItems)
          .where(eq(workItems.teamId, move.teamId)),
        item.id,
        move.placement,
      );
    let rank = await computeRank();
    if (rank && 'needsRebalance' in rank) {
      await rebalanceTeamBacklogRanks(tx, move.teamId);
      rank = await computeRank();
    }
    if (!rank || !('rank' in rank))
      throw new ConflictError(
        'The Team backlog has no room for this placement.',
      );
    const {
      id,
      workItemKey,
      sprintId,
      piId,
      backlogRank,
      commitmentType,
      mutationVersion,
    } = await updateLockedItem(tx, item.id, actor, {
      ...sprintChange.patch,
      backlogRank: rank.rank,
    });
    return {
      workItem: {
        id,
        workItemKey,
        sprintId,
        piId,
        backlogRank,
        commitmentType,
        mutationVersion,
      },
      stretchWasReset: sprintChange.stretchWasReset,
      advisoryWarnings: sprintChange.changed
        ? sprintChange.advisoryWarnings
        : await sprintAdvisoryWarnings(tx, item.featureId, piId),
    };
  });
}
