import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import {
  TagCreateSchema,
  TagMergeSchema,
  TagRenameSchema,
} from '@/domain/work-items';
import { tags, workItemTags } from '@/persistence/schema';
import {
  ConflictError,
  requireRecord,
  validate,
  ValidationError,
  type OrganizationTransaction,
} from '../organization/errors';
import { workItemWrite } from './work-item-store';

function readTags(db: PgliteDatabase, query?: string, id?: string) {
  return db
    .select({
      id: tags.id,
      name: tags.name,
      itemCount: count(workItemTags.workItemId),
    })
    .from(tags)
    .leftJoin(workItemTags, eq(workItemTags.tagId, tags.id))
    .where(
      and(
        id ? eq(tags.id, id) : undefined,
        query
          ? sql`strpos(lower(${tags.name}), lower(${query})) > 0`
          : undefined,
      ),
    )
    .groupBy(tags.id)
    .orderBy(asc(tags.name));
}

export function listTags(db: PgliteDatabase, query?: string) {
  return readTags(db, query);
}

export async function createTag(db: PgliteDatabase, input: unknown) {
  const { name } = validate(TagCreateSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    const [tag] = await tx
      .insert(tags)
      .values({ name, createdBy: actor, updatedBy: actor })
      .onConflictDoNothing()
      .returning();
    if (!tag) throw new ConflictError('A Tag with that name already exists.');
    return { id: tag.id, name: tag.name, itemCount: 0 };
  });
}

export async function renameTag(
  db: PgliteDatabase,
  id: string,
  input: unknown,
) {
  const { name } = validate(TagRenameSchema, input);
  return workItemWrite(db, async (tx, actor) => {
    if (
      await tx.$count(tags, and(eq(tags.name, name), sql`${tags.id} <> ${id}`))
    )
      throw new ConflictError('A Tag with that name already exists.');
    requireRecord(
      await tx
        .update(tags)
        .set({ name, updatedBy: actor })
        .where(eq(tags.id, id))
        .returning(),
      'Tag',
    );
    return requireRecord(await readTags(tx, undefined, id), 'Tag');
  });
}

export async function mergeTag(
  db: PgliteDatabase,
  sourceId: string,
  input: unknown,
) {
  const { targetTagId } = validate(TagMergeSchema, input);
  if (sourceId === targetTagId)
    throw new ValidationError('Choose a different Tag.');
  return workItemWrite(db, async (tx) => {
    const selected = await tx
      .select({ id: tags.id, name: tags.name })
      .from(tags)
      .where(inArray(tags.id, [sourceId, targetTagId]))
      .orderBy(asc(tags.id))
      .for('update');
    requireRecord(
      selected.filter(({ id }) => id === sourceId),
      'Source Tag',
    );
    const target = requireRecord(
      selected.filter(({ id }) => id === targetTagId),
      'Target Tag',
    );
    const notes = await tx
      .select()
      .from(workItemTags)
      .where(eq(workItemTags.tagId, sourceId));
    const added = notes.length
      ? await tx
          .insert(workItemTags)
          .values(notes.map((row) => ({ ...row, tagId: targetTagId })))
          .onConflictDoNothing()
          .returning({ id: workItemTags.workItemId })
      : [];
    await tx.delete(workItemTags).where(eq(workItemTags.tagId, sourceId));
    await tx.delete(tags).where(eq(tags.id, sourceId));
    return {
      mergedInto: target,
      transferredCount: added.length,
      targetItemCount: await tx.$count(
        workItemTags,
        eq(workItemTags.tagId, targetTagId),
      ),
    };
  });
}

export function deleteTag(db: PgliteDatabase, id: string) {
  return workItemWrite(db, async (tx) => {
    requireRecord(
      await tx
        .select({ id: tags.id })
        .from(tags)
        .where(eq(tags.id, id))
        .for('update'),
      'Tag',
    );
    if (await tx.$count(workItemTags, eq(workItemTags.tagId, id)))
      throw new ConflictError('This Tag is still in use.');
    await tx.delete(tags).where(eq(tags.id, id));
    return { deletedId: id };
  });
}

export async function findOrCreateTag(
  tx: OrganizationTransaction,
  name: string,
  actor: string,
) {
  const [tag] = await tx
    .insert(tags)
    .values({ name, createdBy: actor, updatedBy: actor })
    .onConflictDoNothing()
    .returning({ id: tags.id, name: tags.name });
  return (
    tag ??
    requireRecord(
      await tx
        .select({ id: tags.id, name: tags.name })
        .from(tags)
        .where(eq(tags.name, name))
        .for('key share'),
      'Tag',
    )
  );
}
