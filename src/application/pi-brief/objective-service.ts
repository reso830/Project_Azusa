import { and, asc, desc, eq, inArray, type SQL } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  CreatePiObjectiveSchema,
  DeletePiObjectiveSchema,
  UpdatePiObjectiveSchema,
  type PiBriefObjectiveItem,
} from '@/domain/pi-brief';
import {
  features,
  piObjectiveFeatures,
  piObjectives,
} from '@/persistence/schema';
import {
  ConflictError,
  PreviewConflict,
  requireRecord,
  validate,
  type OrganizationTransaction as Tx,
} from '../organization/errors';
import { workItemWrite } from '../work-items/work-item-store';
import { lockActiveBriefContext } from './brief-guards';

type Scope = { teamId: string; piId: string };
const naturalOrder = new Intl.Collator('en', { numeric: true });

export async function readPiObjectivesInTx(
  tx: Tx,
  filter: SQL | undefined,
): Promise<PiBriefObjectiveItem[]> {
  const rows = await tx
    .select({
      id: piObjectives.id,
      text: piObjectives.text,
      commitment: piObjectives.commitment,
      bvPlanned: piObjectives.bvPlanned,
      sortOrder: piObjectives.sortOrder,
      mutationVersion: piObjectives.mutationVersion,
    })
    .from(piObjectives)
    .where(filter)
    .orderBy(
      asc(piObjectives.commitment),
      desc(piObjectives.bvPlanned),
      asc(piObjectives.sortOrder),
      asc(piObjectives.createdAt),
      asc(piObjectives.id),
    );
  const linked = await readLinkedFeatures(
    tx,
    rows.map(({ id }) => id),
  );
  return rows.map((row) => ({
    ...row,
    features: linked
      .filter(({ objectiveId }) => objectiveId === row.id)
      .map(({ id, featureKey, name, colorToken }) => ({
        id,
        featureKey,
        name,
        colorToken,
      })),
  }));
}

async function readLinkedFeatures(tx: Tx, objectiveIds: string[]) {
  const rows = await tx
    .select({
      objectiveId: piObjectiveFeatures.objectiveId,
      id: features.id,
      featureKey: features.featureKey,
      name: features.name,
      colorToken: features.colorToken,
    })
    .from(piObjectiveFeatures)
    .innerJoin(features, eq(features.id, piObjectiveFeatures.featureId))
    .where(inArray(piObjectiveFeatures.objectiveId, objectiveIds));
  return rows.sort((a, b) => naturalOrder.compare(a.featureKey, b.featureKey));
}

async function readObjective(tx: Tx, id: string) {
  return {
    objective: requireRecord(
      await readPiObjectivesInTx(tx, eq(piObjectives.id, id)),
      'PI objective',
    ),
  };
}

async function linkFeatures(
  tx: Tx,
  objectiveId: string,
  { teamId, piId }: Scope,
  featureIds: readonly string[],
  createdBy: string,
) {
  const ids = [...new Set(featureIds)];
  if (!ids.length) return;
  const valid = await tx
    .select({ id: features.id })
    .from(features)
    .where(
      and(
        inArray(features.id, ids),
        eq(features.owningTeamId, teamId),
        eq(features.piId, piId),
      ),
    )
    .for('share');
  if (valid.length !== ids.length)
    throw new ConflictError('Choose Features owned by this Team in this PI.');
  await tx
    .insert(piObjectiveFeatures)
    .values(ids.map((featureId) => ({ objectiveId, featureId, createdBy })));
}

async function lockObjective(tx: Tx, id: string) {
  const objective = requireRecord(
    await tx
      .select()
      .from(piObjectives)
      .where(eq(piObjectives.id, id))
      .for('update'),
    'PI objective',
  );
  await lockActiveBriefContext(tx, objective);
  return objective;
}

export async function createPiObjective(db: PgliteDatabase, input: unknown) {
  const { featureIds = [], ...data } = validate(CreatePiObjectiveSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockActiveBriefContext(tx, data);
    const { id } = requireRecord(
      await tx
        .insert(piObjectives)
        .values({ ...data, createdBy: actor, updatedBy: actor })
        .returning({ id: piObjectives.id }),
      'PI objective',
    );
    await linkFeatures(tx, id, data, featureIds, actor);
    return readObjective(tx, id);
  });
}

export async function updatePiObjective(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const { expectedMutationVersion, featureIds, ...patch } = validate(
    UpdatePiObjectiveSchema,
    input,
  );
  return workItemWrite(db, async (tx, actor) => {
    const objective = await lockObjective(tx, id);
    if (objective.mutationVersion !== expectedMutationVersion)
      throw new ConflictError(
        'This PI objective changed. Refresh before saving.',
      );
    await tx
      .update(piObjectives)
      .set({
        ...patch,
        mutationVersion: expectedMutationVersion + 1,
        updatedBy: actor,
      })
      .where(eq(piObjectives.id, id));
    if (featureIds) {
      await tx
        .delete(piObjectiveFeatures)
        .where(eq(piObjectiveFeatures.objectiveId, id));
      await linkFeatures(tx, id, objective, featureIds, actor);
    }
    return readObjective(tx, id);
  });
}

export async function deletePiObjective(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const { expectedMutationVersion, expectedLinkedFeatureIds } = validate(
    DeletePiObjectiveSchema,
    input,
  );
  return workItemWrite(db, async (tx) => {
    const objective = await lockObjective(tx, id);
    const { features: currentLinkedFeatures } = (await readObjective(tx, id))
      .objective;
    const expected = new Set(expectedLinkedFeatureIds);
    if (
      objective.mutationVersion !== expectedMutationVersion ||
      expected.size !== currentLinkedFeatures.length ||
      currentLinkedFeatures.some((feature) => !expected.has(feature.id))
    )
      throw new PreviewConflict(
        'This PI objective changed. Review it before deleting.',
        { currentLinkedFeatures },
      );
    await tx.delete(piObjectives).where(eq(piObjectives.id, id));
    return { deletedId: id };
  });
}
