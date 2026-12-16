import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  max,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '@/domain/audit/actor';
import { IdPathSchema } from '@/domain/organization/schemas';
import {
  deriveCurrentHighLevelEstimate,
  deriveParticipatingTeams,
  type EstimateRevisionView,
  type FeatureDetail,
  type FeatureSummary,
  type ProjectSummary,
  type RegistryView,
} from '@/domain/registry/read-models';
import {
  CreateEstimateRevisionSchema,
  CreateFeatureSchema,
  CreateProjectSchema,
  formatAutoFeatureKey,
  MoveProjectFeaturesSchema,
  normalizeKeyForCompare,
  RegistryQuerySchema,
  UpdateEstimateRevisionSchema,
  UpdateFeatureSchema,
  UpdateProjectSchema,
  type HighLevelEstimateUnit,
} from '@/domain/registry/schemas';
import {
  featureEstimateRevisions,
  featureKeySequences,
  features,
  pis,
  projects,
  teams,
  trains,
  workItems,
  workItemTeamChanges,
} from '@/persistence/schema';
import {
  ConflictError,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  writeOrganization,
} from '../organization/errors';
import { resolveWorkItemActor } from '../work-items/actor-resolver';
import {
  guardWorkItemReferences,
  reconcileFeatureWorkItems,
} from '../work-items/work-item-store';

type Project = typeof projects.$inferSelect;
type Feature = typeof features.$inferSelect;
type Estimate = typeof featureEstimateRevisions.$inferSelect;
type ActorOptions = { actor?: string };

const duplicateProject = 'A Project with this name already exists in this ART.';
const duplicateFeature = 'A Feature with this key already exists in this ART.';
const featureKeyOrder = new Intl.Collator('en', { numeric: true });

async function requireActiveArt(db: PgliteDatabase, id: string) {
  const art = requireRecord(
    await db.select().from(trains).where(eq(trains.id, id)),
    'ART',
  );
  requireActive(art, 'ART');
}

async function findProject(db: PgliteDatabase, id: string) {
  return requireRecord(
    await db.select().from(projects).where(eq(projects.id, id)),
    'Project',
  );
}

async function checkOwnership(
  db: PgliteDatabase,
  trainId: string,
  project: Project,
  owningTeamId: string,
  piId: string,
  previous?: Feature,
) {
  const team = requireRecord(
    await db.select().from(teams).where(eq(teams.id, owningTeamId)),
    'Team',
  );
  const pi = requireRecord(
    await db.select().from(pis).where(eq(pis.id, piId)),
    'PI',
  );
  if (
    project.trainId !== trainId ||
    team.trainId !== trainId ||
    pi.trainId !== trainId
  ) {
    throw new ValidationError(
      'The Project, owning Team, and PI must belong to the Feature’s ART.',
    );
  }
  if (owningTeamId !== previous?.owningTeamId) requireActive(team, 'Team');
  if (piId !== previous?.piId) requireActive(pi, 'PI');
}

function mapAudit({
  createdAt,
  updatedAt,
  createdBy,
  updatedBy,
}: Pick<Project, 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) {
  return {
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    createdBy,
    updatedBy,
  };
}

function mapEstimate(row: Estimate): EstimateRevisionView {
  const edited = row.updatedAt.getTime() !== row.createdAt.getTime();
  return {
    id: row.id,
    revisionNumber: row.revisionNumber,
    estimateValue: Number(row.estimateValue),
    estimateUnit: row.estimateUnit,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    editedAt: edited ? row.updatedAt.toISOString() : null,
    editedBy: edited ? row.updatedBy : null,
  };
}

function readFeatureRows(db: PgliteDatabase, filter: SQL) {
  return db
    .select({
      ...getTableColumns(features),
      projectName: projects.name,
      projectColor: projects.color,
      owningTeamName: teams.name,
      owningTeamStatus: teams.recordStatus,
      piName: pis.name,
      piStatus: pis.recordStatus,
    })
    .from(features)
    .innerJoin(projects, eq(features.projectId, projects.id))
    .innerJoin(teams, eq(features.owningTeamId, teams.id))
    .innerJoin(pis, eq(features.piId, pis.id))
    .where(filter);
}

async function readFeatureSummaries(
  db: PgliteDatabase,
  filter: SQL,
): Promise<FeatureSummary[]> {
  const rows = await readFeatureRows(db, filter);
  if (!rows.length) return [];
  const revisions = await db
    .selectDistinctOn([featureEstimateRevisions.featureId], {
      estimate: featureEstimateRevisions,
      count:
        sql<number>`count(*) over (partition by ${featureEstimateRevisions.featureId})`.mapWith(
          Number,
        ),
    })
    .from(featureEstimateRevisions)
    .innerJoin(features, eq(featureEstimateRevisions.featureId, features.id))
    .where(filter)
    .orderBy(
      asc(featureEstimateRevisions.featureId),
      desc(featureEstimateRevisions.revisionNumber),
    );
  const byFeature = new Map(
    revisions.map((row) => [row.estimate.featureId, row]),
  );
  rows.sort(
    (a, b) =>
      featureKeyOrder.compare(a.featureKey, b.featureKey) ||
      a.id.localeCompare(b.id, 'en'),
  );
  return rows.map((row) => {
    const current = byFeature.get(row.id);
    return {
      ...row,
      ...mapAudit(row),
      currentEstimate: current ? mapEstimate(current.estimate) : null,
      estimateRevisionCount: current?.count ?? 0,
    };
  });
}

function mapProject(
  project: Project,
  owned: Parameters<typeof deriveParticipatingTeams>[0],
): ProjectSummary {
  return {
    ...project,
    ...mapAudit(project),
    featureCount: owned.length,
    participatingTeams: deriveParticipatingTeams(owned),
  };
}

async function readFeatureDetail(
  db: PgliteDatabase,
  id: string,
): Promise<FeatureDetail> {
  const record = requireRecord(
    await readFeatureRows(db, eq(features.id, id)),
    'Feature',
  );
  await requireActiveArt(db, record.trainId);
  const rows = await db
    .select()
    .from(featureEstimateRevisions)
    .where(eq(featureEstimateRevisions.featureId, id))
    .orderBy(asc(featureEstimateRevisions.revisionNumber));
  const estimateHistory = rows.map(mapEstimate);
  return {
    ...record,
    ...mapAudit(record),
    currentEstimate: deriveCurrentHighLevelEstimate(estimateHistory),
    estimateRevisionCount: estimateHistory.length,
    estimateHistory,
  };
}

export function getRegistryView(
  db: PgliteDatabase,
  input: unknown = {},
): Promise<RegistryView> {
  const { trainId } = validate(RegistryQuerySchema, input);
  return db.transaction(async (tx) => {
    const active = await tx
      .select({
        id: trains.id,
        name: trains.name,
        recordStatus: trains.recordStatus,
      })
      .from(trains)
      .where(eq(trains.recordStatus, 'active'))
      .orderBy(asc(trains.name), asc(trains.id));
    if (trainId && !active.some((train) => train.id === trainId))
      await requireActiveArt(tx, trainId);
    const selected = trainId ?? active[0]?.id;
    if (!selected)
      return {
        trains: active,
        selectedTrainId: null,
        nextFeatureKey: null,
        teams: [],
        pis: [],
        projects: [],
        features: [],
      };

    const featureList = await readFeatureSummaries(
      tx,
      eq(features.trainId, selected),
    );
    const projectRows = await tx
      .select()
      .from(projects)
      .where(eq(projects.trainId, selected))
      .orderBy(asc(projects.name), asc(projects.id));
    const teamRows = await tx
      .select({
        id: teams.id,
        name: teams.name,
        recordStatus: teams.recordStatus,
      })
      .from(teams)
      .where(eq(teams.trainId, selected))
      .orderBy(asc(teams.name), asc(teams.id));
    const piRows = await tx
      .select({
        id: pis.id,
        name: pis.name,
        startDate: pis.startDate,
        endDate: pis.endDate,
        lifecycleStatus: pis.lifecycleStatus,
        recordStatus: pis.recordStatus,
      })
      .from(pis)
      .where(eq(pis.trainId, selected))
      .orderBy(asc(pis.startDate), asc(pis.id));
    const linkedTeams = new Set(
      featureList.map(({ owningTeamId }) => owningTeamId),
    );
    const linkedPis = new Set(featureList.map(({ piId }) => piId));
    const byProject = new Map<string, FeatureSummary[]>();
    for (const feature of featureList) {
      const owned = byProject.get(feature.projectId);
      if (owned) owned.push(feature);
      else byProject.set(feature.projectId, [feature]);
    }
    const [sequence] = await tx
      .select({ lastNumber: featureKeySequences.lastNumber })
      .from(featureKeySequences)
      .where(eq(featureKeySequences.trainId, selected));
    const usedKeys = new Set(
      featureList.map(({ featureKey }) => normalizeKeyForCompare(featureKey)),
    );
    let number = (sequence?.lastNumber ?? 0) + 1;
    while (usedKeys.has(normalizeKeyForCompare(formatAutoFeatureKey(number))))
      number++;
    return {
      trains: active,
      selectedTrainId: selected,
      nextFeatureKey: formatAutoFeatureKey(number),
      teams: teamRows.filter(
        ({ id, recordStatus }) =>
          recordStatus === 'active' || linkedTeams.has(id),
      ),
      pis: piRows.filter(
        ({ id, recordStatus }) =>
          recordStatus === 'active' || linkedPis.has(id),
      ),
      projects: projectRows.map((row) =>
        mapProject(row, byProject.get(row.id) ?? []),
      ),
      features: featureList,
    };
  });
}

export async function createProject(
  db: PgliteDatabase,
  input: unknown,
  options: ActorOptions = {},
) {
  const data = validate(CreateProjectSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      await requireActiveArt(tx, data.trainId);
      const row = requireRecord(
        await tx
          .insert(projects)
          .values({ ...data, createdBy: actor, updatedBy: actor })
          .returning(),
        'Project',
      );
      return mapProject(row, []);
    },
    duplicateProject,
  );
}

export async function updateProject(
  db: PgliteDatabase,
  projectId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: projectId });
  const data = validate(UpdateProjectSchema, input);
  return writeOrganization(
    db,
    async (tx) => {
      await requireActiveArt(tx, (await findProject(tx, id)).trainId);
      const row = requireRecord(
        await tx
          .update(projects)
          .set({ ...data, updatedBy: resolveActor(options.actor) })
          .where(eq(projects.id, id))
          .returning(),
        'Project',
      );
      return mapProject(
        row,
        await readFeatureRows(tx, eq(features.projectId, id)),
      );
    },
    duplicateProject,
  );
}

export async function deleteProject(db: PgliteDatabase, projectId: string) {
  const { id } = validate(IdPathSchema, { id: projectId });
  return writeOrganization(
    db,
    async (tx) => {
      await requireActiveArt(tx, (await findProject(tx, id)).trainId);
      await guardWorkItemReferences(
        tx,
        eq(workItems.projectId, id),
        'Project',
        or(
          eq(workItemTeamChanges.fromProjectId, id),
          eq(workItemTeamChanges.toProjectId, id),
        ),
      );
      const count = await tx.$count(features, eq(features.projectId, id));
      if (count > 0) {
        const label = count === 1 ? 'Feature' : 'Features';
        throw new ConflictError(
          `Remove ${count} ${label} from this Project before deleting it.`,
        );
      }
      await tx.delete(projects).where(eq(projects.id, id));
      return { deletedId: id };
    },
    'This Project is referenced by other records.',
  );
}

export async function getFeatureDetail(db: PgliteDatabase, featureId: string) {
  const { id } = validate(IdPathSchema, { id: featureId });
  return db.transaction((tx) => readFeatureDetail(tx, id));
}

export async function moveProjectFeatures(
  db: PgliteDatabase,
  projectId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: projectId });
  const { targetProjectId } = validate(MoveProjectFeaturesSchema, input);
  if (id === targetProjectId)
    throw new ValidationError('Choose another Project.');
  return writeOrganization(db, async (tx) => {
    const candidates = await tx
      .select()
      .from(projects)
      .where(inArray(projects.id, [id, targetProjectId]))
      .orderBy(asc(projects.id))
      .for('update');
    const project = requireRecord(
      candidates.filter((row) => row.id === id),
      'Project',
    );
    const target = requireRecord(
      candidates.filter((row) => row.id === targetProjectId),
      'Project',
    );
    if (project.trainId !== target.trainId)
      throw new ValidationError('Both Projects must belong to the same ART.');
    await requireActiveArt(tx, project.trainId);
    const rows = await tx
      .update(features)
      .set({ projectId: target.id, updatedBy: resolveActor(options.actor) })
      .where(eq(features.projectId, id))
      .returning({ id: features.id });
    if (rows.length)
      await reconcileFeatureWorkItems(
        tx,
        rows.map(({ id }) => id),
        target.id,
        await resolveWorkItemActor(tx),
      );
    const owned = await readFeatureSummaries(
      tx,
      eq(features.projectId, target.id),
    );
    return {
      moved: rows.length,
      project: mapProject(project, []),
      target: mapProject(target, owned),
    };
  });
}

async function nextFeatureKey(
  db: PgliteDatabase,
  trainId: string,
  actor: string,
) {
  // The upsert locks the counter until the Feature creation transaction finishes.
  while (true) {
    const { lastNumber } = requireRecord(
      await db
        .insert(featureKeySequences)
        .values({ trainId, lastNumber: 1, createdBy: actor, updatedBy: actor })
        .onConflictDoUpdate({
          target: featureKeySequences.trainId,
          set: {
            lastNumber: sql`${featureKeySequences.lastNumber} + 1`,
            updatedBy: actor,
          },
        })
        .returning({ lastNumber: featureKeySequences.lastNumber }),
      'Feature key sequence',
    );
    const key = formatAutoFeatureKey(lastNumber);
    const collision = await db.$count(
      features,
      and(
        eq(features.trainId, trainId),
        sql`lower(trim(${features.featureKey})) = lower(${key})`,
      ),
    );
    if (!collision) return key;
  }
}

async function insertRevision(
  db: PgliteDatabase,
  featureId: string,
  revisionNumber: number,
  {
    value,
    unit,
    note,
  }: { value: number; unit: HighLevelEstimateUnit; note?: string | null },
  actor: string,
) {
  const row = requireRecord(
    await db
      .insert(featureEstimateRevisions)
      .values({
        featureId,
        revisionNumber,
        estimateValue: String(value),
        estimateUnit: unit,
        note,
        createdBy: actor,
        updatedBy: actor,
      })
      .returning(),
    'Estimate revision',
  );
  return mapEstimate(row);
}

export async function createFeature(
  db: PgliteDatabase,
  input: unknown,
  options: ActorOptions = {},
) {
  const { initialEstimate, featureKey, ...data } = validate(
    CreateFeatureSchema,
    input,
  );
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      const project = await findProject(tx, data.projectId);
      await requireActiveArt(tx, project.trainId);
      await checkOwnership(
        tx,
        project.trainId,
        project,
        data.owningTeamId,
        data.piId,
      );
      const key =
        featureKey ?? (await nextFeatureKey(tx, project.trainId, actor));
      const row = requireRecord(
        await tx
          .insert(features)
          .values({
            ...data,
            trainId: project.trainId,
            featureKey: key,
            createdBy: actor,
            updatedBy: actor,
          })
          .returning({ id: features.id }),
        'Feature',
      );
      if (initialEstimate)
        await insertRevision(tx, row.id, 1, initialEstimate, actor);
      return readFeatureDetail(tx, row.id);
    },
    duplicateFeature,
  );
}

export async function updateFeature(
  db: PgliteDatabase,
  featureId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  const data = validate(UpdateFeatureSchema, input);
  return writeOrganization(
    db,
    async (tx) => {
      const current = requireRecord(
        await tx
          .select()
          .from(features)
          .where(eq(features.id, id))
          .for('update'),
        'Feature',
      );
      await requireActiveArt(tx, current.trainId);
      const project = await findProject(
        tx,
        data.projectId ?? current.projectId,
      );
      await checkOwnership(
        tx,
        current.trainId,
        project,
        data.owningTeamId ?? current.owningTeamId,
        data.piId ?? current.piId,
        current,
      );
      if (data.owningTeamId && data.owningTeamId !== current.owningTeamId)
        await guardWorkItemReferences(
          tx,
          eq(workItems.featureId, id),
          'Feature',
        );
      await tx
        .update(features)
        .set({ ...data, updatedBy: resolveActor(options.actor) })
        .where(eq(features.id, id));
      if (project.id !== current.projectId)
        await reconcileFeatureWorkItems(
          tx,
          [id],
          project.id,
          await resolveWorkItemActor(tx),
        );
      return readFeatureDetail(tx, id);
    },
    duplicateFeature,
  );
}

export async function deleteFeature(db: PgliteDatabase, featureId: string) {
  const { id } = validate(IdPathSchema, { id: featureId });
  return writeOrganization(
    db,
    async (tx) => {
      const current = requireRecord(
        await tx.select().from(features).where(eq(features.id, id)),
        'Feature',
      );
      await requireActiveArt(tx, current.trainId);
      await guardWorkItemReferences(tx, eq(workItems.featureId, id), 'Feature');
      await tx.delete(features).where(eq(features.id, id));
      return { deletedId: id };
    },
    'This Feature is referenced by other records.',
  );
}

export async function addFeatureEstimateRevision(
  db: PgliteDatabase,
  featureId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  const data = validate(CreateEstimateRevisionSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(
    db,
    async (tx) => {
      const current = requireRecord(
        await tx
          .select()
          .from(features)
          .where(eq(features.id, id))
          .for('update'),
        'Feature',
      );
      await requireActiveArt(tx, current.trainId);
      const [number] = await tx
        .select({ latest: max(featureEstimateRevisions.revisionNumber) })
        .from(featureEstimateRevisions)
        .where(eq(featureEstimateRevisions.featureId, id));
      const revision = await insertRevision(
        tx,
        id,
        (number?.latest ?? 0) + 1,
        data,
        actor,
      );
      await tx
        .update(features)
        .set({ updatedBy: actor })
        .where(eq(features.id, id));
      return { revision, feature: await readFeatureDetail(tx, id) };
    },
    'The Estimate History changed. Reload the Feature and try again.',
  );
}

export async function updateLatestEstimateRevision(
  db: PgliteDatabase,
  featureId: string,
  revisionId: string,
  input: unknown,
  options: ActorOptions = {},
) {
  const { id } = validate(IdPathSchema, { id: featureId });
  validate(IdPathSchema, { id: revisionId });
  const { value, unit, note } = validate(UpdateEstimateRevisionSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    const current = requireRecord(
      await tx.select().from(features).where(eq(features.id, id)).for('update'),
      'Feature',
    );
    await requireActiveArt(tx, current.trainId);
    const filter = eq(featureEstimateRevisions.featureId, id);
    const existing = requireRecord(
      await tx
        .select()
        .from(featureEstimateRevisions)
        .where(and(filter, eq(featureEstimateRevisions.id, revisionId))),
      'Estimate revision',
    );
    const [number] = await tx
      .select({ latest: max(featureEstimateRevisions.revisionNumber) })
      .from(featureEstimateRevisions)
      .where(filter);
    if (existing.revisionNumber !== number?.latest)
      throw new ConflictError(
        'Only the latest estimate revision can be edited.',
      );
    const [revision] = await tx
      .update(featureEstimateRevisions)
      .set({
        estimateValue: value === undefined ? undefined : String(value),
        estimateUnit: unit,
        note,
        updatedAt: new Date(
          Math.max(Date.now(), existing.updatedAt.getTime() + 1),
        ),
        updatedBy: actor,
      })
      .where(eq(featureEstimateRevisions.id, revisionId))
      .returning();
    await tx
      .update(features)
      .set({ updatedBy: actor })
      .where(eq(features.id, id));
    return {
      revision: mapEstimate(revision!),
      feature: await readFeatureDetail(tx, id),
    };
  });
}
