import { conflict, invalidField } from '../lib/errors.js';
import { recordActivity } from './activity.js';
import { changeProject } from './events.js';
import { lockProject } from './projects.js';

const STATUS_ORDER = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];

/**
 * Where a task goes on the board: the chosen column, or the first one for the status. Projects
 * that use the standard columns have none, so the status alone decides. Requires the project lock.
 */
export async function resolveColumn(tx, projectId, { status, columnId }) {
  if (columnId) {
    const column = await tx.boardColumn.findFirst({ where: { id: columnId, projectId } });
    if (!column) throw conflict('That column no longer exists. Refresh the page and try again.');
    if (column.status !== status) {
      throw invalidField('columnId', 'This column belongs to another status');
    }
    return column.id;
  }
  const first = await tx.boardColumn.findFirst({
    where: { projectId, status },
    orderBy: { position: 'asc' },
  });
  return first?.id ?? null;
}

/**
 * Replaces the project's columns with this list, in this order within each status. An empty list
 * brings back the standard ones. Every status keeps a column, so tasks always have a place: those
 * from a removed column go to the first remaining one of the same status.
 */
export const saveColumns = (access, input) =>
  changeProject(access, { type: 'columns.changed' }, async (tx) => {
    const { userId, projectId } = access;
    await lockProject(tx, projectId);
    const existing = new Map(
      (await tx.boardColumn.findMany({ where: { projectId } })).map((column) => [
        column.id,
        column,
      ]),
    );
    for (const { id, status } of input) {
      if (!id) continue;
      if (!existing.has(id)) {
        throw conflict('Someone else changed the columns. Refresh the page and try again.');
      }
      if (existing.get(id).status !== status) {
        throw invalidField('columns', 'A column cannot move to another status');
      }
    }

    const kept = input.flatMap(({ id }) => id ?? []);
    await tx.boardColumn.deleteMany({ where: { projectId, id: { notIn: kept } } });
    const ordered = STATUS_ORDER.flatMap((status) =>
      input.filter((column) => column.status === status),
    );
    for (const [position, { id, status, name }] of ordered.entries()) {
      if (id) await tx.boardColumn.update({ where: { id }, data: { name, position } });
      else await tx.boardColumn.create({ data: { projectId, status, name, position } });
    }
    // Written as SQL so that tasks do not look as if someone had just edited them.
    await tx.$executeRaw`
      UPDATE "Task" SET "columnId" = first.id
      FROM (
        SELECT DISTINCT ON (status) id, status FROM "BoardColumn"
        WHERE "projectId" = ${projectId}::uuid ORDER BY status, position
      ) AS first
      WHERE "Task"."projectId" = ${projectId}::uuid AND "Task"."columnId" IS NULL
        AND "Task".status = first.status`;
    await recordActivity(tx, { userId, projectId, action: 'columns.changed' });
  });
