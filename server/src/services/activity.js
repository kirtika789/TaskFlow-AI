import { invalidField } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

/** Call inside the transaction that makes the change, so the log cannot disagree with it. */
export const recordActivity = (tx, { userId, projectId, taskId, action, metadata }) =>
  tx.activityLog.create({ data: { userId, projectId, taskId, action, metadata } });

/** Newest first. Pass the last id received as `cursor` to get older entries. */
export async function listActivity(projectId, { cursor, limit }) {
  if (cursor && !(await prisma.activityLog.findFirst({ where: { id: cursor, projectId } }))) {
    throw invalidField('cursor', 'That entry no longer exists');
  }
  const entries = await prisma.activityLog.findMany({
    where: { projectId },
    select: {
      id: true,
      action: true,
      metadata: true,
      taskId: true,
      createdAt: true,
      user: { select: { id: true, name: true, avatar: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  const page = entries.slice(0, limit);
  return { activity: page, nextCursor: entries.length > limit ? page.at(-1).id : null };
}
