import { and, asc, desc, eq } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  ChecklistTemplateCreateSchema,
  ChecklistTemplateReorderSchema,
  ChecklistTemplateUpdateSchema,
  type TeamTemplatesView,
  type WorkItemLayout,
  type TemplateChecklistKind,
} from '@/domain/work-items';
import {
  teams,
  trains,
  workItemChecklistTemplates,
} from '@/persistence/schema';
import {
  requireActive,
  requireRecord,
  validate,
  type OrganizationTransaction,
} from '../organization/errors';
import { selectedOrder, workItemWrite } from './work-item-store';

const template = workItemChecklistTemplates;
type Scope = {
  teamId: string;
  layoutKind: WorkItemLayout;
  checklistKind: TemplateChecklistKind;
};

function scopeFilter({ teamId, layoutKind, checklistKind }: Scope) {
  return and(
    eq(template.teamId, teamId),
    eq(template.layoutKind, layoutKind),
    eq(template.checklistKind, checklistKind),
  );
}

async function lockActiveTeam(tx: OrganizationTransaction, id: string) {
  const { team, train } = requireRecord(
    await tx
      .select({ team: teams, train: trains })
      .from(teams)
      .innerJoin(trains, eq(trains.id, teams.trainId))
      .where(eq(teams.id, id))
      .for('update', { of: teams }),
    'Team',
  );
  requireActive(train, 'ART');
  requireActive(team, 'Team');
}

export async function getTeamTemplates(
  db: PgliteDatabase,
  teamId: string,
): Promise<TeamTemplatesView> {
  return db.transaction(async (tx) => {
    const team = requireRecord(
      await tx.select().from(teams).where(eq(teams.id, teamId)),
      'Team',
    );
    const rows = await tx
      .select()
      .from(template)
      .where(eq(template.teamId, teamId))
      .orderBy(asc(template.sortOrder), asc(template.id));
    const group = (
      layoutKind: WorkItemLayout,
      checklistKind: TemplateChecklistKind,
    ) =>
      rows
        .filter(
          (row) =>
            row.layoutKind === layoutKind &&
            row.checklistKind === checklistKind,
        )
        .map(({ id, label, sortOrder }) => ({ id, label, sortOrder }));
    return {
      team: {
        id: team.id,
        name: team.name,
        isArchived: team.recordStatus === 'archived',
      },
      templates: {
        full_story: {
          dor: group('full_story', 'dor'),
          dod: group('full_story', 'dod'),
        },
        light_story: { dod: group('light_story', 'dod') },
        bug: { dor: group('bug', 'dor'), dod: group('bug', 'dod') },
      },
    };
  });
}

export async function createTemplateItem(db: PgliteDatabase, input: unknown) {
  const data = validate(ChecklistTemplateCreateSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockActiveTeam(tx, data.teamId);
    const [last] = await tx
      .select({ order: template.sortOrder })
      .from(template)
      .where(scopeFilter(data))
      .orderBy(desc(template.sortOrder))
      .limit(1);
    const sortOrder = (last?.order ?? -1) + 1;
    return requireRecord(
      await tx
        .insert(template)
        .values({ ...data, sortOrder, createdBy: actor, updatedBy: actor })
        .returning(),
      'Template item',
    );
  });
}

export async function updateTemplateItem(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const data = validate(ChecklistTemplateUpdateSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const item = requireRecord(
      await tx.select().from(template).where(eq(template.id, id)),
      'Template item',
    );
    await lockActiveTeam(tx, item.teamId);
    return requireRecord(
      await tx
        .update(template)
        .set({ ...data, updatedBy: actor })
        .where(eq(template.id, id))
        .returning(),
      'Template item',
    );
  });
}

export async function reorderTemplateItems(db: PgliteDatabase, input: unknown) {
  const data = validate(ChecklistTemplateReorderSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    await lockActiveTeam(tx, data.teamId);
    selectedOrder(
      data.orderedIds,
      await tx
        .select({ id: template.id })
        .from(template)
        .where(scopeFilter(data)),
    );
    for (const [sortOrder, id] of data.orderedIds.entries())
      await tx
        .update(template)
        .set({ sortOrder, updatedBy: actor })
        .where(eq(template.id, id));
    return { orderedIds: data.orderedIds };
  });
}

export function deleteTemplateItem(db: PgliteDatabase, id: string) {
  return workItemWrite(db, async (tx) => {
    const item = requireRecord(
      await tx.select().from(template).where(eq(template.id, id)),
      'Template item',
    );
    await lockActiveTeam(tx, item.teamId);
    requireRecord(
      await tx.delete(template).where(eq(template.id, id)).returning(),
      'Template item',
    );
    return { deletedId: id };
  });
}
