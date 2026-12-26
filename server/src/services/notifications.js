import { notFound } from '../lib/errors.js';
import { rolesWith } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';
import { emitToUser } from '../realtime.js';

const MAX_MESSAGE = 500;

const fields = {
  id: true,
  userId: true,
  type: true,
  message: true,
  isRead: true,
  createdAt: true,
  relatedTaskId: true,
  relatedProjectId: true,
};
const withProject = { ...fields, project: { select: { id: true, name: true } } };

const toNotification = ({ userId: _userId, ...notification }) => notification;

/**
 * Saves one notification per person, inside the transaction that caused it. The person who acted
 * is never notified, nor is anyone who can no longer open the project.
 */
export async function createNotifications(tx, { userId: actorId, project }, input) {
  const candidates = [...new Set(input.userIds)].filter((id) => id && id !== actorId);
  if (candidates.length === 0) return [];
  const allowed = await tx.teamMember.findMany({
    where: {
      teamId: project.teamId,
      userId: { in: candidates },
      OR: [
        { role: { in: rolesWith('project:manage') } },
        { user: { projectMemberships: { some: { projectId: project.id } } } },
      ],
    },
    select: { userId: true },
  });
  if (allowed.length === 0) return [];
  const actor = await tx.user.findUniqueOrThrow({ where: { id: actorId }, select: { name: true } });
  const message = `${actor.name} ${input.message}`.slice(0, MAX_MESSAGE);
  return tx.notification.createManyAndReturn({
    data: allowed.map(({ userId }) => ({
      userId,
      type: input.type,
      message,
      relatedTaskId: input.taskId,
      relatedProjectId: input.projectDeleted ? null : project.id,
    })),
    select: fields,
  });
}

/** Call after the transaction commits. The notification is already saved if nobody is online. */
export function deliver(notifications) {
  for (const notification of notifications) {
    emitToUser(notification.userId, 'notification:new', toNotification(notification));
  }
}

const countUnread = (userId) => prisma.notification.count({ where: { userId, isRead: false } });

export async function listNotifications(userId, { page, pageSize, unread }) {
  const where = { userId, ...(unread && { isRead: false }) };
  const [total, unreadCount, notifications] = await Promise.all([
    prisma.notification.count({ where }),
    countUnread(userId),
    prisma.notification.findMany({
      where,
      select: withProject,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return {
    notifications: notifications.map(toNotification),
    unreadCount,
    page,
    pageSize,
    total,
  };
}

/** Tells the person's other tabs too, so every badge agrees. */
async function announceRead(userId) {
  const unreadCount = await countUnread(userId);
  emitToUser(userId, 'notifications:read', { unreadCount });
  return { unreadCount };
}

export async function markRead(userId, id) {
  const { count } = await prisma.notification.updateMany({
    where: { id, userId },
    data: { isRead: true },
  });
  if (count === 0) throw notFound('Notification not found');
  return announceRead(userId);
}

export async function markAllRead(userId) {
  await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return announceRead(userId);
}
