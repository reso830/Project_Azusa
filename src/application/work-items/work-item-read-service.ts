import { and, asc, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import type { z } from 'zod';
import { computeTeamIterationSchedule } from '@/domain/organization/cadence';
import { resolveOperatorToday } from '../backlog/sprint-change';
import { readWorkItemDependenciesInTx } from '../dependencies/dependency-read-service';
import {
  computeChecklistProgress,
  deriveWorkItemLayout,
  getCloseActionLabel,
  getVisibleChecklistKinds,
  type ListWorkItemsQuerySchema,
  type WorkItemDetail,
  type WorkItemSummary,
  type WorkItemAdvisoryWarning,
} from '@/domain/work-items';
import {
  categories,
  features,
  iterations,
  members,
  memberTeamAssignments,
  milestones,
  pis,
  projects,
  tags,
  teams,
  trains,
  workflowStates,
  workItemComments,
  workItemHistoryEvents,
  workItemReproSteps,
  workItems,
  workItemTags,
} from '@/persistence/schema';
import { assignmentAt } from '../organization/organization-service';
import {
  requireRecord,
  type OrganizationTransaction,
} from '../organization/errors';
import { linkedExternalIdsInTx } from '../dependencies/external-placement-reconcile';
import { affectedWorkItemRisksInTx } from '../pi-brief/brief-guards';
import { formatActorDisplay } from './actor-resolver';
import {
  bugFields,
  getWorkflow,
  itemToday,
  linkedInternalIdsInTx,
  readChecklists,
  userStoryFields,
  type WorkItemOptions,
} from './work-item-store';

function readItems(db: PgliteDatabase, filter?: SQL) {
  return db
    .select({
      item: workItems,
      train: trains,
      team: teams,
      project: projects,
      category: categories,
      feature: features,
      pi: pis,
      sprint: iterations,
      owner: members,
      state: workflowStates,
    })
    .from(workItems)
    .innerJoin(trains, eq(trains.id, workItems.trainId))
    .innerJoin(teams, eq(teams.id, workItems.teamId))
    .innerJoin(projects, eq(projects.id, workItems.projectId))
    .innerJoin(categories, eq(categories.id, workItems.categoryId))
    .leftJoin(features, eq(features.id, workItems.featureId))
    .leftJoin(pis, eq(pis.id, workItems.piId))
    .leftJoin(iterations, eq(iterations.id, workItems.sprintId))
    .leftJoin(members, eq(members.id, workItems.ownerId))
    .leftJoin(workflowStates, eq(workflowStates.id, workItems.stateId))
    .where(filter)
    .orderBy(desc(workItems.updatedAt), asc(workItems.id));
}

type ItemRow = Awaited<ReturnType<typeof readItems>>[number];

function displayName(name: string, status: 'active' | 'archived') {
  return status === 'archived' ? `${name} (Archived)` : name;
}

async function readItemTags(db: PgliteDatabase, ids: string[]) {
  if (!ids.length) return new Map<string, WorkItemSummary['tags']>();
  const rows = await db
    .select({
      workItemId: workItemTags.workItemId,
      id: tags.id,
      name: tags.name,
    })
    .from(workItemTags)
    .innerJoin(tags, eq(tags.id, workItemTags.tagId))
    .where(inArray(workItemTags.workItemId, ids))
    .orderBy(asc(tags.name));
  const byItem = new Map<string, { id: string; name: string }[]>();
  for (const { workItemId, ...tag } of rows) {
    const list = byItem.get(workItemId) ?? [];
    list.push(tag);
    byItem.set(workItemId, list);
  }
  return byItem;
}

function summarize(
  {
    item,
    train,
    team,
    project,
    category,
    feature,
    pi,
    sprint,
    owner,
    state,
  }: ItemRow,
  itemTags: WorkItemSummary['tags'],
): WorkItemSummary {
  return {
    id: item.id,
    workItemKey: item.workItemKey,
    itemType: item.itemType,
    layout: deriveWorkItemLayout(item.itemType, category.semanticRole),
    title: item.title,
    trainId: train.id,
    trainName: displayName(train.name, train.recordStatus),
    projectId: project.id,
    projectName: project.name,
    projectColor: project.color,
    teamId: team.id,
    teamName: displayName(team.name, team.recordStatus),
    categoryId: category.id,
    categoryName: displayName(category.name, category.recordStatus),
    categoryShortLabel: category.shortLabel,
    categoryColor: category.color,
    featureId: feature?.id ?? null,
    featureKey: feature?.featureKey ?? null,
    featureName: feature?.name ?? null,
    featureColorToken: feature?.colorToken ?? null,
    piId: pi?.id ?? null,
    piName: pi ? displayName(pi.name, pi.recordStatus) : null,
    sprintId: sprint?.id ?? null,
    sprintName: sprint ? displayName(sprint.name, sprint.recordStatus) : null,
    ownerId: owner?.id ?? null,
    ownerName: owner ? displayName(owner.fullName, owner.recordStatus) : null,
    ownerInitials: owner?.initials ?? null,
    ownerAvatarColor: owner?.avatarColor ?? null,
    state: state && {
      id: state.id,
      slug: state.slug,
      name: state.name,
      stateType: state.stateType,
      color: state.color,
    },
    sizeSp: item.sizeSp,
    isRemoved: item.isRemoved,
    removedReason: item.removedReason,
    bugSeverity: item.bugSeverity,
    commitmentType: item.commitmentType,
    isBlocked: item.isBlocked,
    blockedReason: item.blockedReason,
    tags: itemTags,
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function listWorkItems(
  db: PgliteDatabase,
  query: z.output<typeof ListWorkItemsQuerySchema>,
) {
  return db.transaction(async (tx) => {
    const rows = await readItems(
      tx,
      and(
        query.q
          ? or(
              sql`strpos(lower(${workItems.workItemKey}), lower(${query.q})) > 0`,
              sql`strpos(lower(${workItems.title}), lower(${query.q})) > 0`,
            )
          : undefined,
        query.trainId ? eq(workItems.trainId, query.trainId) : undefined,
        query.teamId ? eq(workItems.teamId, query.teamId) : undefined,
        query.projectId ? eq(workItems.projectId, query.projectId) : undefined,
        query.featureId ? eq(workItems.featureId, query.featureId) : undefined,
        query.itemType ? eq(workItems.itemType, query.itemType) : undefined,
        query.stateId ? eq(workItems.stateId, query.stateId) : undefined,
        query.includeRemoved ? undefined : eq(workItems.isRemoved, false),
      ),
    );
    const itemTags = await readItemTags(
      tx,
      rows.map(({ item }) => item.id),
    );
    const filterTrains = await tx
      .select({ id: trains.id, name: trains.name })
      .from(trains)
      .orderBy(asc(trains.name), asc(trains.id));
    const filterTeams = await tx
      .select({ id: teams.id, name: teams.name, trainId: teams.trainId })
      .from(teams)
      .where(query.trainId ? eq(teams.trainId, query.trainId) : undefined)
      .orderBy(asc(teams.name), asc(teams.id));
    const filterProjects = await tx
      .select({
        id: projects.id,
        name: projects.name,
        trainId: projects.trainId,
      })
      .from(projects)
      .where(query.trainId ? eq(projects.trainId, query.trainId) : undefined)
      .orderBy(asc(projects.name), asc(projects.id));
    const states = await tx
      .select({
        id: workflowStates.id,
        name: workflowStates.name,
        slug: workflowStates.slug,
        color: workflowStates.color,
        stateType: workflowStates.stateType,
      })
      .from(workflowStates)
      .orderBy(asc(workflowStates.name));
    return {
      items: rows.map((row) => summarize(row, itemTags.get(row.item.id) ?? [])),
      filters: {
        trains: filterTrains,
        teams: filterTeams,
        projects: filterProjects,
        states,
      },
    };
  });
}

async function readPickerOptions(
  db: OrganizationTransaction,
  item: {
    trainId: string;
    teamId: string;
    categoryId: string | null;
    piId: string | null;
    sprintId: string | null;
    ownerId: string | null;
  },
  options: WorkItemOptions,
): Promise<WorkItemDetail['pickerOptions']> {
  const today = itemToday(options);
  const sprintToday = (await resolveOperatorToday(db, options.tz, options))
    .today;
  const team = requireRecord(
    await db.select().from(teams).where(eq(teams.id, item.teamId)),
    'Team',
  );
  const projectsOptions = await db
    .select({ id: projects.id, name: projects.name, color: projects.color })
    .from(projects)
    .where(eq(projects.trainId, item.trainId))
    .orderBy(asc(projects.name), asc(projects.id));
  const featureOptions = await db
    .select({
      id: features.id,
      name: features.name,
      projectId: features.projectId,
      teamId: features.owningTeamId,
      featureKey: features.featureKey,
      colorToken: features.colorToken,
    })
    .from(features)
    .where(
      and(
        eq(features.trainId, item.trainId),
        eq(features.owningTeamId, item.teamId),
      ),
    )
    .orderBy(asc(features.name), asc(features.id));
  const categoryOptions = await db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.trainId, item.trainId),
        eq(categories.kind, 'development'),
        or(
          eq(categories.recordStatus, 'active'),
          item.categoryId ? eq(categories.id, item.categoryId) : undefined,
        ),
      ),
    )
    .orderBy(asc(categories.sortOrder), asc(categories.id));
  const piOptions = await db
    .select()
    .from(pis)
    .where(
      and(
        eq(pis.trainId, item.trainId),
        or(
          eq(pis.recordStatus, 'active'),
          item.piId ? eq(pis.id, item.piId) : undefined,
        ),
      ),
    )
    .orderBy(asc(pis.startDate), asc(pis.id));
  const sprintOptions = await db
    .select({ sprint: iterations, piStatus: pis.recordStatus })
    .from(iterations)
    .innerJoin(pis, eq(pis.id, iterations.piId))
    .where(
      and(
        eq(pis.trainId, item.trainId),
        or(
          and(
            eq(iterations.recordStatus, 'active'),
            eq(pis.recordStatus, 'active'),
          ),
          item.sprintId ? eq(iterations.id, item.sprintId) : undefined,
        ),
      ),
    )
    .orderBy(asc(iterations.startDate), asc(iterations.id));
  const memberOptions = await db
    .select({ member: members, teamId: memberTeamAssignments.teamId })
    .from(members)
    .leftJoin(
      memberTeamAssignments,
      and(eq(memberTeamAssignments.memberId, members.id), assignmentAt(today)),
    )
    .where(
      or(
        and(
          eq(members.recordStatus, 'active'),
          eq(memberTeamAssignments.teamId, item.teamId),
        ),
        item.ownerId ? eq(members.id, item.ownerId) : undefined,
      ),
    )
    .orderBy(asc(members.fullName), asc(members.id));
  const milestoneOptions = await db
    .select({ id: milestones.id, name: milestones.name, date: milestones.date })
    .from(milestones)
    .where(eq(milestones.teamId, item.teamId))
    .orderBy(asc(milestones.date), asc(milestones.id));

  return {
    projects: projectsOptions,
    features: featureOptions,
    categories: categoryOptions.map((category) => ({
      id: category.id,
      name: category.name,
      shortLabel: category.shortLabel,
      color: category.color,
      layout: deriveWorkItemLayout(
        category.semanticRole === 'maintenance_bugs' ? 'bug' : 'story',
        category.semanticRole,
      ),
      isArchived: category.recordStatus === 'archived',
    })),
    pis: piOptions.map(({ id, name, recordStatus }) => ({
      id,
      name,
      isArchived: recordStatus === 'archived',
    })),
    sprints: sprintOptions
      .filter(
        ({ sprint }) =>
          sprint.id === item.sprintId ||
          computeTeamIterationSchedule(
            sprint,
            team.id,
            team.sprintOffsetWorkdays,
          ).scheduledEndDate >= sprintToday,
      )
      .map(({ sprint, piStatus }) => ({
        id: sprint.id,
        name: sprint.name,
        piId: sprint.piId,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        isArchived:
          sprint.recordStatus === 'archived' || piStatus === 'archived',
      })),
    members: memberOptions.map(({ member, teamId }) => ({
      id: member.id,
      name: member.fullName,
      initials: member.initials,
      avatarColor: member.avatarColor,
      isArchived: member.recordStatus === 'archived',
      isTransferred: teamId !== item.teamId,
    })),
    milestones: milestoneOptions,
  };
}

export async function getWorkItemDraftOptions(
  db: PgliteDatabase,
  teamId: string,
  options: WorkItemOptions = {},
) {
  return db.transaction(async (tx) => {
    const team = requireRecord(
      await tx.select().from(teams).where(eq(teams.id, teamId)),
      'Team',
    );
    return readPickerOptions(
      tx,
      {
        trainId: team.trainId,
        teamId,
        categoryId: null,
        piId: null,
        sprintId: null,
        ownerId: null,
      },
      options,
    );
  });
}

export async function readWorkItemDetail(
  tx: OrganizationTransaction,
  id: string,
  options: WorkItemOptions = {},
): Promise<WorkItemDetail> {
  const row = requireRecord(
    await readItems(tx, eq(workItems.id, id)),
    'Work item',
  );
  const { item, category, feature } = row;
  const summary = summarize(row, (await readItemTags(tx, [id])).get(id) ?? []);
  const pickerOptions = await readPickerOptions(tx, row.item, options);
  const workflow = await getWorkflow(tx, category);
  const warnings: WorkItemAdvisoryWarning[] = [];
  if (feature && item.piId && feature.piId !== item.piId) {
    const [featurePi] = await tx
      .select({ name: pis.name })
      .from(pis)
      .where(eq(pis.id, feature.piId));
    warnings.push({
      code: 'featurePiMismatch',
      message: `Feature ${feature.featureKey} is planned in ${featurePi?.name ?? 'another PI'}`,
    });
  }
  const milestone = pickerOptions.milestones.find(
    ({ id }) => id === item.milestoneId,
  );
  if (milestone && item.targetDate && item.targetDate > milestone.date)
    warnings.push({
      code: 'targetAfterMilestone',
      message: `Target date is after ${milestone.name} (${milestone.date})`,
    });
  const checklistRows = await readChecklists(tx, id);
  const checklists = Object.fromEntries(
    getVisibleChecklistKinds(summary.layout).map((kind) => {
      const items = checklistRows
        .filter(({ checklistKind }) => checklistKind === kind)
        .map(({ id, checklistKind, label, status, source, sortOrder }) => ({
          id,
          checklistKind,
          label,
          status,
          source,
          sortOrder,
        }));
      return [kind, { items, ...computeChecklistProgress(items) }];
    }),
  );
  const reproSteps =
    item.itemType === 'bug'
      ? await tx
          .select({
            id: workItemReproSteps.id,
            stepText: workItemReproSteps.stepText,
            sortOrder: workItemReproSteps.sortOrder,
          })
          .from(workItemReproSteps)
          .where(eq(workItemReproSteps.workItemId, id))
          .orderBy(
            asc(workItemReproSteps.sortOrder),
            asc(workItemReproSteps.id),
          )
      : [];
  const comments = await tx
    .select()
    .from(workItemComments)
    .where(eq(workItemComments.workItemId, id))
    .orderBy(asc(workItemComments.createdAt), asc(workItemComments.id));
  const history = await tx
    .select()
    .from(workItemHistoryEvents)
    .where(eq(workItemHistoryEvents.workItemId, id))
    .orderBy(
      desc(workItemHistoryEvents.recordedAt),
      desc(workItemHistoryEvents.id),
    );
  const actorIds = [
    ...new Set([
      item.createdBy,
      item.updatedBy,
      ...comments.map(({ createdBy }) => createdBy),
      ...history.map(({ recordedBy }) => recordedBy),
    ]),
  ]
    .filter((id) => id.startsWith('member:'))
    .map((id) => id.slice('member:'.length));
  const actorMembers = actorIds.length
    ? await tx
        .select({
          id: members.id,
          fullName: members.fullName,
          initials: members.initials,
          avatarColor: members.avatarColor,
          recordStatus: members.recordStatus,
        })
        .from(members)
        .where(inArray(members.id, actorIds))
    : [];
  const actors = new Map(actorMembers.map((member) => [member.id, member]));
  const [relatedSourceItem] = item.relatedSourceItemId
    ? await tx
        .select({
          id: workItems.id,
          workItemKey: workItems.workItemKey,
          title: workItems.title,
        })
        .from(workItems)
        .where(eq(workItems.id, item.relatedSourceItemId))
    : [];
  const internalIds = await linkedInternalIdsInTx(tx, id);
  const externalIds = await linkedExternalIdsInTx(tx, id);
  const affectedRisks = (operation: 'delete' | 'move') =>
    affectedWorkItemRisksInTx(
      tx,
      [id],
      internalIds,
      externalIds,
      operation,
      false,
    );
  const committed = (await options.hasCommitmentHistory?.(tx, id)) ?? false;
  const transferred = pickerOptions.members.find(
    ({ id }) => id === item.ownerId,
  )?.isTransferred;
  return {
    ...summary,
    dependencies: await readWorkItemDependenciesInTx(
      tx,
      id,
      (await resolveOperatorToday(tx, options.tz, options)).today,
    ),
    affectedRiskLinksOnDelete: await affectedRisks('delete'),
    affectedRiskLinksOnTeamMove: await affectedRisks('move'),
    ownerName:
      transferred && row.owner?.recordStatus === 'active'
        ? `${summary.ownerName} (Transferred)`
        : summary.ownerName,
    mutationVersion: item.mutationVersion,
    createdByDuplicate: item.createdByDuplicate,
    closeActionLabel: getCloseActionLabel(summary.layout, category.shortLabel),
    description: item.description,
    stretchReason: item.stretchReason,
    removedNote: item.removedNote,
    targetDate: item.targetDate,
    milestoneId: item.milestoneId,
    createdAt: item.createdAt.toISOString(),
    createdBy: item.createdBy,
    updatedBy: item.updatedBy,
    createdByDisplayName: formatActorDisplay(item.createdBy, actors),
    updatedByDisplayName: formatActorDisplay(item.updatedBy, actors),
    userStory: summary.layout === 'full_story' ? userStoryFields(item) : null,
    bug: item.itemType === 'bug' ? bugFields(item) : null,
    warnings,
    workflow,
    checklists,
    reproSteps,
    canDelete: !committed,
    deleteBlockedReason: committed
      ? 'In a PI or Sprint commitment: use Remove.'
      : null,
    comments: comments.map(({ id, body, createdAt, createdBy }) => ({
      id,
      body,
      createdAt: createdAt.toISOString(),
      createdBy,
      authorDisplayName: formatActorDisplay(createdBy, actors),
      authorInitials:
        actors.get(createdBy.slice('member:'.length))?.initials ??
        (createdBy === 'local:sm' ? 'SM' : '?'),
      authorAvatarColor:
        actors.get(createdBy.slice('member:'.length))?.avatarColor ?? null,
    })),
    history: history.map(
      ({ id, eventType, summary, recordedAt, recordedBy, payloadJson }) => ({
        id,
        eventType,
        summary,
        recordedAt: recordedAt.toISOString(),
        recordedBy,
        payloadJson,
        actorDisplayName: formatActorDisplay(recordedBy, actors),
      }),
    ),
    relatedSourceItem: relatedSourceItem ?? null,
    pickerOptions,
  };
}

export function getWorkItemDetail(
  db: PgliteDatabase,
  id: string,
  options: WorkItemOptions = {},
) {
  return db.transaction((tx) => readWorkItemDetail(tx, id, options));
}
