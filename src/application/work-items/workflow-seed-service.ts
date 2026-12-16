import { and, eq } from 'drizzle-orm';
import {
  CANONICAL_WORKFLOW_DEFINITIONS,
  CANONICAL_WORKFLOW_STATES,
} from '../../domain/work-items/constants';
import {
  categories,
  workflows,
  workflowStateOrder,
} from '../../persistence/schema';
import {
  requireRecord,
  type OrganizationTransaction,
} from '../organization/errors';

const stateIdsBySlug = new Map(
  CANONICAL_WORKFLOW_STATES.map(({ slug, id }) => [slug, id]),
);

function canonicalStateId(
  slug: (typeof CANONICAL_WORKFLOW_STATES)[number]['slug'],
) {
  const id = stateIdsBySlug.get(slug);
  if (!id) throw new Error(`Missing canonical workflow state ${slug}.`);
  return id;
}

async function readDefaultWorkflow(
  tx: OrganizationTransaction,
  trainId: string,
  definition: (typeof CANONICAL_WORKFLOW_DEFINITIONS)[number],
) {
  return requireRecord(
    await tx
      .select({ id: workflows.id })
      .from(workflows)
      .where(
        and(
          eq(workflows.trainId, trainId),
          eq(workflows.kind, definition.kind),
          eq(workflows.name, definition.name),
        ),
      ),
    `${definition.name} workflow`,
  );
}

export async function ensureDefaultWorkflowsForTrain(
  tx: OrganizationTransaction,
  trainId: string,
  actor: string,
) {
  await tx
    .insert(workflows)
    .values(
      CANONICAL_WORKFLOW_DEFINITIONS.map(({ kind, name, targetStateSlug }) => ({
        trainId,
        name,
        kind,
        targetStateId: canonicalStateId(targetStateSlug),
        createdBy: actor,
        updatedBy: actor,
      })),
    )
    .onConflictDoNothing();

  for (const definition of CANONICAL_WORKFLOW_DEFINITIONS) {
    const { id: workflowId } = await readDefaultWorkflow(
      tx,
      trainId,
      definition,
    );
    await tx
      .insert(workflowStateOrder)
      .values(
        definition.stateSlugs.map((slug, sortOrder) => ({
          workflowId,
          sortOrder,
          stateId: canonicalStateId(slug),
        })),
      )
      .onConflictDoNothing();
  }
}

export async function resolveDefaultWorkflowIdForCategory(
  tx: OrganizationTransaction,
  trainId: string,
  semanticRole: (typeof categories.$inferSelect)['semanticRole'],
): Promise<string | null> {
  if (semanticRole === null) return null;
  const [delivery, bug] = CANONICAL_WORKFLOW_DEFINITIONS;
  const definition = semanticRole === 'maintenance_bugs' ? bug : delivery;
  return (await readDefaultWorkflow(tx, trainId, definition)).id;
}
