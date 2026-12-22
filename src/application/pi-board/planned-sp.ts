import { and, eq, inArray, sum } from 'drizzle-orm';
import { categories } from '@/persistence/schema/categories';
import { buffers } from '@/persistence/schema/pi-board';
import { workItems } from '@/persistence/schema/work-items';
import type { OrganizationTransaction } from '../organization/errors';
import { computePlannedSpBreakdown } from '@/domain/pi-board/buffers';

type Breakdown = ReturnType<typeof computePlannedSpBreakdown>;

export async function readTeamPiPlannedSp(
  tx: OrganizationTransaction,
  teamId: string,
  iterationIds: readonly string[],
  activeCategoryIds: readonly string[],
) {
  const emptyRow = () => new Map(iterationIds.map((id) => [id, 0]));
  const plannedSpByIteration = emptyRow();
  const plannedSpByCategoryAndIteration = new Map(
    activeCategoryIds.map((id) => [id, emptyRow()]),
  );
  const breakdownByIteration = new Map<string, Breakdown>();
  const totalsBySprint = {
    plannedSpByIteration,
    plannedSpByCategoryAndIteration,
    breakdownByIteration,
  };
  if (iterationIds.length === 0)
    return { ...totalsBySprint, archivedPlannedCategories: [] };

  const sprintInputs = new Map<
    string,
    {
      items: { commitmentType: 'committed' | 'stretch'; sizeSp: number }[];
      buffers: { status: 'reserved'; sizeSp: number }[];
    }
  >();
  for (const id of iterationIds)
    sprintInputs.set(id, { items: [], buffers: [] });

  const categoryFields = {
    categoryId: categories.id,
    categoryName: categories.name,
    color: categories.color,
    recordStatus: categories.recordStatus,
  };
  const group = Object.values(categoryFields);
  const items = await tx
    .select({
      ...categoryFields,
      iterationId: workItems.sprintId,
      commitmentType: workItems.commitmentType,
      sp: sum(workItems.sizeSp),
    })
    .from(workItems)
    .innerJoin(categories, eq(categories.id, workItems.categoryId))
    .where(
      and(
        eq(workItems.teamId, teamId),
        eq(workItems.isRemoved, false),
        eq(categories.kind, 'development'),
        inArray(workItems.sprintId, [...iterationIds]),
      ),
    )
    .groupBy(...group, workItems.sprintId, workItems.commitmentType);
  const reserves = await tx
    .select({
      ...categoryFields,
      iterationId: buffers.iterationId,
      sp: sum(buffers.sizeSp),
    })
    .from(buffers)
    .innerJoin(categories, eq(categories.id, buffers.categoryId))
    .where(
      and(
        eq(buffers.teamId, teamId),
        eq(buffers.status, 'reserved'),
        eq(categories.kind, 'development'),
        inArray(buffers.iterationId, [...iterationIds]),
      ),
    )
    .groupBy(...group, buffers.iterationId);

  const archived = new Map<string, { categoryName: string; color: string }>();
  for (const row of [...items, ...reserves]) {
    const { iterationId, categoryId } = row;
    const sp = Number(row.sp ?? 0);
    if (iterationId === null || !sp) continue;
    const sprint = sprintInputs.get(iterationId)!;
    if ('commitmentType' in row) {
      sprint.items.push({
        commitmentType:
          row.commitmentType === 'stretch' ? 'stretch' : 'committed',
        sizeSp: sp,
      });
    } else {
      sprint.buffers.push({ status: 'reserved', sizeSp: sp });
    }
    const bySprint =
      plannedSpByCategoryAndIteration.get(categoryId) ?? emptyRow();
    bySprint.set(iterationId, (bySprint.get(iterationId) ?? 0) + sp);
    plannedSpByCategoryAndIteration.set(categoryId, bySprint);
    if (row.recordStatus === 'archived')
      archived.set(categoryId, {
        categoryName: row.categoryName,
        color: row.color,
      });
  }
  for (const [id, sprint] of sprintInputs) {
    const totals = computePlannedSpBreakdown(sprint.items, sprint.buffers);
    breakdownByIteration.set(id, totals);
    plannedSpByIteration.set(id, totals.plannedSp);
  }
  const archivedPlannedCategories = Array.from(
    archived,
    ([categoryId, { categoryName, color }]) => {
      const planned = plannedSpByCategoryAndIteration.get(categoryId)!;
      const byIteration = Array.from(planned, ([iterationId, plannedSp]) => ({
        iterationId,
        plannedSp,
      }));
      return {
        categoryId,
        categoryName,
        color,
        piPlannedSp: byIteration.reduce(
          (total, row) => total + row.plannedSp,
          0,
        ),
        byIteration,
      };
    },
  ).sort((a, b) => a.categoryName.localeCompare(b.categoryName));
  return { ...totalsBySprint, archivedPlannedCategories };
}
