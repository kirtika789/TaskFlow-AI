import { invalidate } from '../lib/cache.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { emitToProject, emitToUsers } from '../realtime.js';
import { listViewerIds } from './access.js';
import { createNotifications, deliver } from './notifications.js';

/**
 * Tells everyone who can open the project, wherever they are in the app, that totals and lists
 * may be out of date. The change is already saved, so a failure here must not look like one.
 */
async function announceWork(projectId, socketId) {
  try {
    emitToUsers(await listViewerIds(projectId), 'work:changed', { projectId }, socketId);
  } catch (error) {
    logger.error('Announcing a project change failed', error);
  }
}

/**
 * Announces a committed change. Open pages receive only what changed, never its content: they
 * fetch that themselves, through the normal permission checks.
 */
export async function publish({ userId, projectId, socketId }, { type, taskId }) {
  await Promise.all([invalidate('task-counts', projectId), invalidate('task-stats', projectId)]);
  const payload = { projectId, type, taskId, actorId: userId };
  emitToProject(projectId, 'project:changed', payload, socketId);
  await announceWork(projectId, socketId);
}

/**
 * Runs a project change in a transaction, then announces it. `work` gets a `notify` function
 * that saves notifications with the change, so they exist exactly when the change does.
 *
 * @param event the event, or a function that builds it from the result
 */
export async function changeProject(access, event, work, options) {
  const saved = [];
  const notify = (tx) => async (input) =>
    saved.push(...(await createNotifications(tx, access, input)));
  const result = await prisma.$transaction((tx) => work(tx, notify(tx)), options);
  await publish(access, typeof event === 'function' ? event(result) : event);
  deliver(saved);
  return result;
}

/**
 * Tells a team's members that its details, people, invitations or projects changed. Call after
 * the change. `alsoTell` is for people who are no longer members.
 */
export async function announceTeam(teamId, alsoTell = []) {
  const members = await prisma.teamMember.findMany({ where: { teamId }, select: { userId: true } });
  const userIds = [...new Set([...members.map((member) => member.userId), ...alsoTell])];
  emitToUsers(userIds, 'team:changed', { teamId });
}
