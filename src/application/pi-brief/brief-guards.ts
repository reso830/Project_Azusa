import { and, eq, inArray, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { isWorkItemRetainedInTeamPi } from '@/domain/pi-brief/scoping';
import {
  confidenceVotes,
  features,
  piObjectiveFeatures,
  piObjectives,
  pis,
  riskHistoryEvents,
  riskLinks,
  risks,
  teams,
  trains,
  voteComments,
  workItemDependencies as edges,
  workItemExternalDependencies as associations,
  workItems,
} from '@/persistence/schema';
import {
  ConflictError,
  requireActive,
  requireRecord,
  type OrganizationTransaction as Tx,
} from '../organization/errors';

type Scope =
  | { trainId: string }
  | { teamId: string }
  | { piId: string }
  | { iterationId: string };
type TargetType = typeof riskLinks.$inferSelect.targetType;

export async function readBriefContextInTx(
  tx: Tx,
  { teamId, piId }: { teamId: string; piId: string },
  lock = false,
) {
  const teamRows = tx.select().from(teams).where(eq(teams.id, teamId));
  const team = requireRecord(
    await (lock ? teamRows.for('share') : teamRows),
    'Team',
  );
  const piRows = tx.select().from(pis).where(eq(pis.id, piId));
  const pi = requireRecord(await (lock ? piRows.for('share') : piRows), 'PI');
  if (team.trainId !== pi.trainId)
    throw new ConflictError('The Team and PI must belong to the same ART.');
  const trainRows = tx.select().from(trains).where(eq(trains.id, team.trainId));
  const train = requireRecord(
    await (lock ? trainRows.for('share') : trainRows),
    'ART',
  );
  return { train, team, pi };
}

// Every PI Brief write calls this, so a save racing an archive fails cleanly.
export async function lockActiveBriefContext(
  tx: Tx,
  scope: { teamId: string; piId: string },
) {
  const context = await readBriefContextInTx(tx, scope, true);
  requireActive(context.train, 'ART');
  requireActive(context.team, 'Team');
  requireActive(context.pi, 'PI');
  return context;
}

export async function guardPiBriefReferences(tx: Tx, scope: Scope) {
  if ('iterationId' in scope) {
    if (
      (await tx.$count(risks, eq(risks.dueSprintId, scope.iterationId))) ||
      (await tx.$count(
        riskLinks,
        and(
          eq(riskLinks.targetType, 'iteration'),
          eq(riskLinks.targetId, scope.iterationId),
        ),
      ))
    )
      throw new ConflictError('This Sprint is referenced by PI Brief risks.');
    return;
  }

  const entity = 'trainId' in scope ? 'ART' : 'teamId' in scope ? 'Team' : 'PI';
  for (const [table, label] of [
    [piObjectives, 'PI objectives'],
    [confidenceVotes, 'confidence votes'],
    [voteComments, 'vote comments'],
    [risks, 'risks'],
  ] as const) {
    const filter =
      'teamId' in scope
        ? eq(table.teamId, scope.teamId)
        : 'piId' in scope
          ? eq(table.piId, scope.piId)
          : 'trainId' in table
            ? eq(table.trainId, scope.trainId)
            : inArray(
                table.piId,
                tx
                  .select({ id: pis.id })
                  .from(pis)
                  .where(eq(pis.trainId, scope.trainId)),
              );
    if (await tx.$count(table, filter))
      throw new ConflictError(
        `This ${entity} is referenced by PI Brief ${label}.`,
      );
  }
}

export function listRisksLinkedToTargetInTx(
  tx: Tx,
  targetType: TargetType,
  targetId: string,
) {
  return tx
    .select({
      id: risks.id,
      riskKey: risks.riskKey,
      title: risks.title,
      roamStatus: risks.roamStatus,
    })
    .from(riskLinks)
    .innerJoin(risks, eq(riskLinks.riskId, risks.id))
    .where(
      and(
        eq(riskLinks.targetType, targetType),
        eq(riskLinks.targetId, targetId),
      ),
    )
    .orderBy(risks.id);
}

function targets(type: TargetType, ids: readonly string[]) {
  return and(eq(riskLinks.targetType, type), inArray(riskLinks.targetId, ids))!;
}

function readLinks(tx: Tx, where: SQL, lock = true) {
  const query = tx
    .select({
      id: riskLinks.id,
      riskId: risks.id,
      riskKey: risks.riskKey,
      title: risks.title,
      roamStatus: risks.roamStatus,
      targetType: riskLinks.targetType,
      targetId: riskLinks.targetId,
      teamId: risks.teamId,
      piId: risks.piId,
    })
    .from(risks)
    .innerJoin(riskLinks, eq(risks.id, riskLinks.riskId))
    .where(where)
    .orderBy(risks.id, riskLinks.id);
  return lock ? query.for('update') : query;
}

async function removeLinks(
  tx: Tx,
  links: { id: string }[],
  actor: string,
  summary: string,
) {
  if (!links.length) return;
  const removed = await tx
    .delete(riskLinks)
    .where(
      inArray(
        riskLinks.id,
        links.map((link) => link.id),
      ),
    )
    .returning({ riskId: riskLinks.riskId });
  const ids = [...new Set(removed.map((link) => link.riskId))];
  if (!ids.length) return;
  await tx
    .update(risks)
    .set({
      mutationVersion: sql`${risks.mutationVersion} + 1`,
      updatedBy: actor,
    })
    .where(inArray(risks.id, ids));
  await tx.insert(riskHistoryEvents).values(
    ids.map((riskId) => ({
      riskId,
      eventType: 'links_changed' as const,
      summary,
      createdBy: actor,
    })),
  );
}

const itemScope = {
  teamId: workItems.teamId,
  piId: workItems.piId,
  featurePiId: features.piId,
};

export async function reconcileRiskLinksForTargetsInTx(
  tx: Tx,
  targetType: TargetType,
  targetIds: readonly string[],
  actor: string,
  summary: string,
  scopeFilter?: 'moved',
) {
  if (!targetIds.length) return;
  if (scopeFilter === 'moved' && targetType !== 'work_item')
    throw new Error('Only Work Items support effective PI filtering.');
  const links = await readLinks(tx, targets(targetType, targetIds));
  if (!links.length) return;
  if (scopeFilter === 'moved') {
    const items = await tx
      .select({ id: workItems.id, ...itemScope })
      .from(workItems)
      .leftJoin(features, eq(features.id, workItems.featureId))
      .where(inArray(workItems.id, targetIds));
    const byId = new Map(items.map((item) => [item.id, item]));
    return removeLinks(
      tx,
      links.filter((link) => {
        const item = byId.get(link.targetId);
        return (
          link.teamId !== null &&
          (!item || !isWorkItemRetainedInTeamPi(item, link.teamId, link.piId))
        );
      }),
      actor,
      summary,
    );
  }
  await removeLinks(tx, links, actor, summary);
}

export async function reconcileIrrelevantDependencyRiskLinksInTx(
  tx: Tx,
  internalDepIds: readonly string[],
  externalDepIds: readonly string[],
  actor: string,
  summary: string,
  excludeWorkItemId?: string,
) {
  if (!internalDepIds.length && !externalDepIds.length) return;
  if (excludeWorkItemId !== undefined && internalDepIds.length)
    throw new Error(
      'Before deleting a Work Item, remove internal dependency risk links unconditionally with reconcileRiskLinksForTargetsInTx.',
    );
  const links = await readLinks(
    tx,
    or(
      internalDepIds.length
        ? targets('internal_dependency', internalDepIds)
        : undefined,
      externalDepIds.length
        ? targets('external_dependency', externalDepIds)
        : undefined,
    )!,
  );
  if (!links.length) return;
  const irrelevant = await irrelevantDependencyLinks(
    tx,
    links,
    internalDepIds,
    externalDepIds,
    excludeWorkItemId === undefined ? [] : [excludeWorkItemId],
  );
  await removeLinks(tx, irrelevant, actor, summary);
}

type RiskLinkRow = Awaited<ReturnType<typeof readLinks>>[number];

async function irrelevantDependencyLinks(
  tx: Tx,
  links: RiskLinkRow[],
  internalDepIds: readonly string[],
  externalDepIds: readonly string[],
  excludedItemIds: string[],
) {
  const internal = internalDepIds.length
    ? await tx
        .select({ id: edges.id, ...itemScope })
        .from(edges)
        .innerJoin(
          workItems,
          or(
            eq(workItems.id, edges.fromWorkItemId),
            eq(workItems.id, edges.toWorkItemId),
          ),
        )
        .leftJoin(features, eq(features.id, workItems.featureId))
        .where(
          and(
            inArray(edges.id, internalDepIds),
            notInArray(workItems.id, excludedItemIds),
          ),
        )
    : [];
  const external = externalDepIds.length
    ? await tx
        .select({ id: associations.externalDependencyId, ...itemScope })
        .from(associations)
        .innerJoin(workItems, eq(workItems.id, associations.workItemId))
        .leftJoin(features, eq(features.id, workItems.featureId))
        .where(
          and(
            inArray(associations.externalDependencyId, externalDepIds),
            notInArray(associations.workItemId, excludedItemIds),
          ),
        )
    : [];
  return links.filter(({ teamId, piId, targetType, targetId }) => {
    if (teamId === null) return false;
    const items = targetType === 'internal_dependency' ? internal : external;
    return !items.some(
      (item) =>
        item.id === targetId && isWorkItemRetainedInTeamPi(item, teamId, piId),
    );
  });
}

type ItemLinkType = Exclude<TargetType, 'feature' | 'iteration'>;

// The given items leave their Team or PI, so only the other endpoints can
// retain a dependency link. Hard deletion also cascades internal edges.
// Pass lock = false in read-only transactions.
export async function affectedWorkItemRisksInTx(
  tx: Tx,
  ids: string[],
  internal: readonly string[],
  external: readonly string[],
  operation: 'delete' | 'move',
  lock = true,
) {
  const links = await readLinks(
    tx,
    or(
      targets('work_item', ids),
      internal.length ? targets('internal_dependency', internal) : undefined,
      external.length ? targets('external_dependency', external) : undefined,
    )!,
    lock,
  );
  const cascades = (link: RiskLinkRow) =>
    // A move keeps ART-level risk links, as reconcileRiskLinksForTargetsInTx does.
    (link.targetType === 'work_item' &&
      (operation === 'delete' || link.teamId !== null)) ||
    (operation === 'delete' && link.targetType === 'internal_dependency');
  const indirect = links.filter((link) => !cascades(link));
  const affected = links.filter(cascades);
  if (indirect.length)
    affected.push(
      ...(await irrelevantDependencyLinks(
        tx,
        indirect,
        operation === 'delete' ? [] : internal,
        external,
        ids,
      )),
    );
  type Impact = Pick<
    RiskLinkRow,
    'riskId' | 'riskKey' | 'title' | 'roamStatus'
  > & { linkTypes: ItemLinkType[] };
  const byRisk = new Map<string, Impact>();
  for (const { riskId, riskKey, title, roamStatus, ...link } of affected) {
    const targetType = link.targetType as ItemLinkType;
    const current = byRisk.get(riskId);
    if (!current)
      byRisk.set(riskId, {
        riskId,
        riskKey,
        title,
        roamStatus,
        linkTypes: [targetType],
      });
    else if (!current.linkTypes.includes(targetType))
      current.linkTypes.push(targetType);
  }
  return [...byRisk.values()];
}

export async function reconcileObjectiveFeaturesForFeatureInTx(
  tx: Tx,
  featureId: string,
) {
  const valid = tx
    .select({ id: piObjectives.id })
    .from(piObjectives)
    .innerJoin(
      features,
      and(
        eq(features.owningTeamId, piObjectives.teamId),
        eq(features.piId, piObjectives.piId),
      ),
    )
    .where(eq(features.id, featureId));
  await tx
    .delete(piObjectiveFeatures)
    .where(
      and(
        eq(piObjectiveFeatures.featureId, featureId),
        notInArray(piObjectiveFeatures.objectiveId, valid),
      ),
    );
}
