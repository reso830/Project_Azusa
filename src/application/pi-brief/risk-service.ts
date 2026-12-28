import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import type { z } from 'zod';
import { formatDependencyDisplayName } from '@/domain/dependencies';
import {
  CreateRiskSchema,
  DeleteRiskSchema,
  formatRiskKey,
  isWorkItemInTeamPi,
  RiskLinkCandidatesQuerySchema,
  ROAM_METADATA,
  UpdateRiskSchema,
  type PiBriefRiskItem,
  type PiBriefView,
  type RiskLinkSchema,
} from '@/domain/pi-brief';
import {
  externalDependencies,
  features,
  iterations,
  members,
  memberTeamAssignments as assignments,
  pis,
  riskHistoryEvents,
  riskKeyCounters,
  riskLinks,
  risks,
  workItemDependencies as edges,
  workItemExternalDependencies as associations,
  workItems,
} from '@/persistence/schema';
import { resolveOperatorToday } from '../backlog/sprint-change';
import { readEndpoints } from '../dependencies/dependency-read-service';
import {
  ConflictError,
  NotFoundError,
  requireRecord,
  validate,
  ValidationError,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import { assignmentAt } from '../organization/organization-service';
import { formatActorDisplay } from '../work-items/actor-resolver';
import {
  workItemWrite,
  type WorkItemOptions,
} from '../work-items/work-item-store';
import { lockActiveBriefContext, readBriefContextInTx } from './brief-guards';

type Scope = { teamId: string; piId: string };
type Risk = typeof risks.$inferSelect;
type Target = z.infer<typeof RiskLinkSchema>;
type Label = { keyLabel: string; titleLabel: string; isRemovedTarget?: true };
type Event = Pick<
  typeof riskHistoryEvents.$inferInsert,
  'eventType' | 'summary' | 'payloadJson'
>;

const naturalOrder = new Intl.Collator('en', { numeric: true });
const targetKey = ({ targetType, targetId }: Target) =>
  targetType + ':' + targetId;

export function readBriefMembersInTx(
  tx: Tx,
  teamId: string,
  pi: Pick<typeof pis.$inferSelect, 'startDate' | 'endDate'>,
  today: string,
): Promise<PiBriefView['context']['teamMembers']> {
  return tx
    .selectDistinct({
      memberId: members.id,
      fullName: members.fullName,
      initials: members.initials,
      role: members.role,
      avatarColor: members.avatarColor,
    })
    .from(members)
    .innerJoin(assignments, eq(assignments.memberId, members.id))
    .where(
      and(
        eq(members.recordStatus, 'active'),
        eq(assignments.teamId, teamId),
        or(
          assignmentAt(today),
          and(
            lte(assignments.startDate, pi.endDate),
            or(
              isNull(assignments.endDate),
              gte(assignments.endDate, pi.startDate),
            ),
          ),
        ),
      ),
    )
    .orderBy(asc(members.fullName), asc(members.id));
}

async function describeTargets(tx: Tx, targets: readonly Target[]) {
  const ids = (type: Target['targetType']) =>
    targets.filter((t) => t.targetType === type).map((t) => t.targetId);
  const labels = new Map<string, Label>();
  const add = (
    targetType: Target['targetType'],
    targetId: string,
    label: Label,
  ) => labels.set(targetKey({ targetType, targetId }), label);

  for (const row of await tx
    .select()
    .from(features)
    .where(inArray(features.id, ids('feature'))))
    add('feature', row.id, { keyLabel: row.featureKey, titleLabel: row.name });
  for (const row of await tx
    .select()
    .from(workItems)
    .where(inArray(workItems.id, ids('work_item'))))
    add('work_item', row.id, {
      keyLabel: row.workItemKey,
      titleLabel: row.title,
      ...(row.isRemoved ? { isRemovedTarget: true } : {}),
    });
  const internal = await tx
    .select()
    .from(edges)
    .where(inArray(edges.id, ids('internal_dependency')));
  const predecessors = new Map(
    (
      await readEndpoints(
        tx,
        inArray(
          workItems.id,
          internal.map((edge) => edge.fromWorkItemId),
        ),
      )
    ).map((item) => [item.id, item]),
  );
  for (const edge of internal) {
    const from = predecessors.get(edge.fromWorkItemId)!;
    add('internal_dependency', edge.id, {
      keyLabel: 'DEP',
      titleLabel: `${formatDependencyDisplayName(edge.name, from.workItemKey, from.title)} · ${from.teamName}`,
    });
  }
  for (const row of await tx
    .select()
    .from(externalDependencies)
    .where(inArray(externalDependencies.id, ids('external_dependency'))))
    add('external_dependency', row.id, {
      keyLabel: 'DEP',
      titleLabel: `${row.title} · ${row.provider}`,
    });
  for (const row of await tx
    .select()
    .from(iterations)
    .where(inArray(iterations.id, ids('iteration'))))
    add('iteration', row.id, {
      keyLabel: row.name,
      titleLabel: 'Sprint capacity',
    });
  return labels;
}

/** Everything a risk of this Team and PI may newly link to. */
async function readLinkableTargets(tx: Tx, { teamId, piId }: Scope) {
  const items = (await readEndpoints(tx, eq(workItems.teamId, teamId)))
    .filter((item) => isWorkItemInTeamPi(item, teamId, piId))
    .map(({ id }) => id);
  const from = alias(workItems, 'from_item');
  const to = alias(workItems, 'to_item');
  const groups: Record<Target['targetType'], { id: string }[]> = {
    feature: await tx
      .select({ id: features.id })
      .from(features)
      .where(and(eq(features.owningTeamId, teamId), eq(features.piId, piId))),
    work_item: items.map((id) => ({ id })),
    internal_dependency: await tx
      .select({ id: edges.id })
      .from(edges)
      .innerJoin(from, eq(from.id, edges.fromWorkItemId))
      .innerJoin(to, eq(to.id, edges.toWorkItemId))
      .where(
        and(
          or(inArray(from.id, items), inArray(to.id, items)),
          eq(from.isRemoved, false),
          eq(to.isRemoved, false),
        ),
      ),
    external_dependency: await tx
      .selectDistinct({ id: associations.externalDependencyId })
      .from(associations)
      .where(inArray(associations.workItemId, items)),
    iteration: await tx
      .select({ id: iterations.id })
      .from(iterations)
      .where(
        and(eq(iterations.piId, piId), eq(iterations.recordStatus, 'active')),
      )
      .orderBy(asc(iterations.startDate), asc(iterations.id)),
  };
  return Object.entries(groups).flatMap(([targetType, rows]) =>
    rows.map(({ id }) => ({
      targetType: targetType as Target['targetType'],
      targetId: id,
    })),
  );
}

export async function listRiskLinkCandidates(
  db: PgliteDatabase,
  input: unknown,
) {
  const {
    q = '',
    kind = 'all',
    ...scope
  } = validate(RiskLinkCandidatesQuerySchema, input);
  const kinds = {
    feature: 'features',
    work_item: 'stories',
    internal_dependency: 'dependencies',
    external_dependency: 'dependencies',
    iteration: 'sprints',
  } as const;
  const order = ['features', 'stories', 'dependencies', 'sprints'];
  return db.transaction(
    async (tx) => {
      await readBriefContextInTx(tx, scope);
      const targets = (await readLinkableTargets(tx, scope)).filter(
        ({ targetType }) => kind === 'all' || kinds[targetType] === kind,
      );
      const labels = await describeTargets(tx, targets);
      const text = ({ keyLabel, titleLabel }: Label) =>
        keyLabel + ' ' + titleLabel;
      return {
        candidates: targets
          .map((target) => ({ ...target, ...labels.get(targetKey(target))! }))
          .filter((row) => text(row).toLowerCase().includes(q.toLowerCase()))
          .sort(
            (a, b) =>
              order.indexOf(kinds[a.targetType]) -
                order.indexOf(kinds[b.targetType]) ||
              // Sprints keep their calendar order.
              (a.targetType === 'iteration'
                ? 0
                : naturalOrder.compare(text(a), text(b))),
          ),
      };
    },
    { accessMode: 'read only' },
  );
}

export async function readTeamRisksInTx(
  tx: Tx,
  scope: Scope & { id?: string },
): Promise<PiBriefRiskItem[]> {
  const rows = await tx
    .select({ risk: risks, owner: members, dueSprintName: iterations.name })
    .from(risks)
    .leftJoin(members, eq(members.id, risks.ownerMemberId))
    .leftJoin(iterations, eq(iterations.id, risks.dueSprintId))
    .where(
      and(
        eq(risks.scopeType, 'team'),
        eq(risks.teamId, scope.teamId),
        eq(risks.piId, scope.piId),
        scope.id ? eq(risks.id, scope.id) : undefined,
      ),
    )
    .orderBy(asc(risks.createdAt), asc(risks.id));
  const ids = rows.map(({ risk }) => risk.id);
  const links = await tx
    .select()
    .from(riskLinks)
    .where(inArray(riskLinks.riskId, ids))
    .orderBy(asc(riskLinks.createdAt), asc(riskLinks.id));
  const labels = await describeTargets(tx, links);
  const history = await tx
    .select()
    .from(riskHistoryEvents)
    .where(inArray(riskHistoryEvents.riskId, ids))
    .orderBy(desc(riskHistoryEvents.createdAt), desc(riskHistoryEvents.id));
  const actors = [
    ...rows.map(({ risk }) => risk.createdBy),
    ...history.map((event) => event.createdBy),
  ];
  const directory = new Map(
    (
      await tx
        .select()
        .from(members)
        .where(
          inArray(
            members.id,
            actors
              .filter((actor) => actor.startsWith('member:'))
              .map((actor) => actor.slice('member:'.length)),
          ),
        )
    ).map((member) => [member.id, member]),
  );
  return rows.map(({ risk, owner, dueSprintName }) => ({
    id: risk.id,
    riskKey: risk.riskKey,
    title: risk.title,
    description: risk.description,
    roamStatus: risk.roamStatus,
    owner: owner && {
      memberId: owner.id,
      fullName: owner.fullName,
      initials: owner.initials,
      role: owner.role,
      avatarColor: owner.avatarColor,
    },
    dueSprintId: risk.dueSprintId,
    dueSprintName,
    dueDate: risk.dueDate,
    planText: risk.planText,
    outcome: risk.outcome,
    outcomeNote: risk.outcomeNote,
    raisedAt: risk.createdAt.toISOString(),
    raisedBy: formatActorDisplay(risk.createdBy, directory),
    mutationVersion: risk.mutationVersion,
    links: links
      .filter(({ riskId }) => riskId === risk.id)
      .map(({ id, targetType, targetId }) => ({
        id,
        targetType,
        targetId,
        ...(labels.get(targetKey({ targetType, targetId })) ?? {
          keyLabel: '—',
          titleLabel: 'Deleted item',
          isRemovedTarget: true,
        }),
      })),
    history: history
      .filter(({ riskId }) => riskId === risk.id)
      .map(({ id, eventType, summary, createdAt, createdBy }) => ({
        id,
        eventType,
        summary,
        createdAt: createdAt.toISOString(),
        createdBy: formatActorDisplay(createdBy, directory),
      })),
  }));
}

async function readRisk(tx: Tx, scope: Scope, id: string) {
  return {
    risk: requireRecord(await readTeamRisksInTx(tx, { ...scope, id }), 'Risk'),
  };
}

async function requireOwner(
  tx: Tx,
  { team, pi }: Awaited<ReturnType<typeof lockActiveBriefContext>>,
  memberId: string,
  options: WorkItemOptions,
) {
  const { today } = await resolveOperatorToday(tx, options.tz, options);
  const owner = (await readBriefMembersInTx(tx, team.id, pi, today)).find(
    (member) => member.memberId === memberId,
  );
  if (!owner)
    throw new ConflictError('Choose an active member of this Team as owner.');
  return owner;
}

async function requireDueSprint(tx: Tx, piId: string, sprintId: string) {
  const [sprint] = await tx
    .select()
    .from(iterations)
    .where(
      and(
        eq(iterations.id, sprintId),
        eq(iterations.piId, piId),
        eq(iterations.recordStatus, 'active'),
      ),
    );
  if (!sprint)
    throw new ConflictError('Choose an active Sprint of this PI as due.');
  return sprint;
}

async function addLinks(
  tx: Tx,
  riskId: string,
  scope: Scope,
  targets: readonly Target[],
  createdBy: string,
) {
  if (!targets.length) return;
  const linkable = new Set(
    (await readLinkableTargets(tx, scope)).map(targetKey),
  );
  if (targets.some((target) => !linkable.has(targetKey(target))))
    throw new ConflictError(
      'Link only active items of this Team in this PI. Refresh the list.',
    );
  await tx
    .insert(riskLinks)
    .values(targets.map((target) => ({ ...target, riskId, createdBy })));
}

const uniqueTargets = (targets: readonly Target[]) => [
  ...new Map(targets.map((target) => [targetKey(target), target])).values(),
];

async function allocateRiskKey(tx: Tx, scope: Scope) {
  const { nextNumber } = requireRecord(
    await tx
      .insert(riskKeyCounters)
      .values({ teamId: scope.teamId, piId: scope.piId, nextNumber: 2 })
      .onConflictDoUpdate({
        target: [riskKeyCounters.teamId, riskKeyCounters.piId],
        set: { nextNumber: sql`${riskKeyCounters.nextNumber} + 1` },
      })
      .returning({ nextNumber: riskKeyCounters.nextNumber }),
    'Risk key counter',
  );
  return formatRiskKey(nextNumber - 1);
}

export async function createTeamRisk(
  db: PgliteDatabase,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { links = [], ...data } = validate(CreateRiskSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const context = await lockActiveBriefContext(tx, data);
    if (data.ownerMemberId)
      await requireOwner(tx, context, data.ownerMemberId, options);
    if (data.dueSprintId)
      await requireDueSprint(tx, data.piId, data.dueSprintId);
    const riskKey = await allocateRiskKey(tx, data);
    const { id } = requireRecord(
      await tx
        .insert(risks)
        .values({
          ...data,
          description: data.description || null,
          planText: data.planText || null,
          scopeType: 'team',
          trainId: context.train.id,
          riskKey,
          createdBy: actor,
          updatedBy: actor,
        })
        .returning({ id: risks.id }),
      'Risk',
    );
    await addLinks(tx, id, data, uniqueTargets(links), actor);
    await tx.insert(riskHistoryEvents).values({
      riskId: id,
      eventType: 'created',
      summary: 'Raised ' + riskKey,
      createdBy: actor,
    });
    return readRisk(tx, data, id);
  });
}

async function lockTeamRisk(
  tx: Tx,
  id: string,
  expectedMutationVersion: number,
) {
  const risk = requireRecord(
    await tx.select().from(risks).where(eq(risks.id, id)).for('update'),
    'Risk',
  );
  if (risk.scopeType !== 'team' || risk.teamId === null)
    throw new NotFoundError('Risk was not found.');
  const scope = { teamId: risk.teamId, piId: risk.piId };
  const context = await lockActiveBriefContext(tx, scope);
  if (risk.mutationVersion !== expectedMutationVersion)
    throw new ConflictError('This risk changed. Refresh before saving.');
  return { risk, scope, context };
}

export async function updateTeamRisk(
  db: PgliteDatabase,
  id: string,
  input: unknown,
  options: WorkItemOptions = {},
) {
  const { expectedMutationVersion, links, title, roamStatus, ...patch } =
    validate(UpdateRiskSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const { risk, scope, context } = await lockTeamRisk(
      tx,
      id,
      expectedMutationVersion,
    );
    const merge = <K extends keyof typeof patch>(key: K) =>
      patch[key] === undefined ? risk[key] : patch[key] || null;
    const next = {
      title: title ?? risk.title,
      roamStatus: roamStatus ?? risk.roamStatus,
      description: merge('description') as Risk['description'],
      ownerMemberId: merge('ownerMemberId') as Risk['ownerMemberId'],
      dueSprintId: merge('dueSprintId') as Risk['dueSprintId'],
      dueDate: merge('dueDate') as Risk['dueDate'],
      planText: merge('planText') as Risk['planText'],
      outcome: merge('outcome') as Risk['outcome'],
      outcomeNote: merge('outcomeNote') as Risk['outcomeNote'],
    };
    if (next.dueSprintId && next.dueDate)
      throw new ValidationError('Choose a Sprint or a date, not both.');

    const events: Event[] = [];
    const record = (
      eventType: Event['eventType'],
      summary: string,
      keys: (keyof typeof next)[],
    ) => {
      const pick = (source: typeof next) =>
        Object.fromEntries(keys.map((key) => [key, source[key]]));
      events.push({
        eventType,
        summary,
        payloadJson: JSON.stringify({ before: pick(risk), after: pick(next) }),
      });
    };
    const changed = (key: keyof typeof next) => next[key] !== risk[key];

    const details = (['title', 'description'] as const).filter(changed);
    if (details.length)
      record('details_updated', 'Updated ' + details.join(' and '), details);
    if (changed('roamStatus'))
      record(
        'roam_changed',
        `Changed ROAM status from ${ROAM_METADATA[risk.roamStatus].label} to ${ROAM_METADATA[next.roamStatus].label}`,
        ['roamStatus'],
      );
    if (changed('ownerMemberId')) {
      const owner =
        next.ownerMemberId &&
        (await requireOwner(tx, context, next.ownerMemberId, options));
      record(
        'owner_changed',
        owner ? 'Changed owner to ' + owner.fullName : 'Cleared the owner',
        ['ownerMemberId'],
      );
    }
    if (changed('dueSprintId') || changed('dueDate')) {
      let due = next.dueDate;
      if (changed('dueSprintId') && next.dueSprintId)
        due = (await requireDueSprint(tx, scope.piId, next.dueSprintId)).name;
      record(
        'due_changed',
        due ? 'Changed due to ' + due : 'Cleared the due target',
        ['dueSprintId', 'dueDate'],
      );
    }
    if (changed('planText'))
      record(
        'plan_changed',
        'Updated the ' + ROAM_METADATA[next.roamStatus].planLabel.toLowerCase(),
        ['planText'],
      );
    if (changed('outcome') || changed('outcomeNote'))
      record(
        'outcome_changed',
        !changed('outcome')
          ? 'Updated the outcome note'
          : next.outcome
            ? 'Recorded the outcome as ' + next.outcome
            : 'Cleared the outcome',
        ['outcome', 'outcomeNote'],
      );

    if (links) {
      const current = await tx
        .select()
        .from(riskLinks)
        .where(eq(riskLinks.riskId, id));
      const kept = new Set(links.map(targetKey));
      const existing = new Set(current.map(targetKey));
      const removed = current.filter((link) => !kept.has(targetKey(link)));
      const added = uniqueTargets(links).filter(
        (link) => !existing.has(targetKey(link)),
      );
      // Links already present may point at Removed items, so check only new ones.
      await addLinks(tx, id, scope, added, actor);
      if (added.length || removed.length) {
        const labels = await describeTargets(tx, [...added, ...removed]);
        const names = (targets: readonly Target[]) =>
          targets
            .map((target) => {
              const label = labels.get(targetKey(target));
              return label ? label.keyLabel + ' ' + label.titleLabel : 'item';
            })
            .join(', ');
        events.push({
          eventType: 'links_changed',
          summary: [
            added.length ? 'Linked ' + names(added) : '',
            removed.length ? 'Unlinked ' + names(removed) : '',
          ]
            .filter(Boolean)
            .join('. '),
        });
        await tx.delete(riskLinks).where(
          inArray(
            riskLinks.id,
            removed.map((link) => link.id),
          ),
        );
      }
    }
    await tx
      .update(risks)
      .set({
        ...next,
        mutationVersion: expectedMutationVersion + 1,
        updatedBy: actor,
      })
      .where(eq(risks.id, id));
    if (events.length)
      await tx
        .insert(riskHistoryEvents)
        .values(
          events.map((event) => ({ ...event, riskId: id, createdBy: actor })),
        );
    return readRisk(tx, scope, id);
  });
}

export async function deleteTeamRisk(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const { expectedMutationVersion } = validate(DeleteRiskSchema, input);
  return workItemWrite(db, async (tx) => {
    await lockTeamRisk(tx, id, expectedMutationVersion);
    await tx.delete(risks).where(eq(risks.id, id));
    return { deletedId: id };
  });
}
