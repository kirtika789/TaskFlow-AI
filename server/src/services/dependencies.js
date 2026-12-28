import { conflict, invalidField, notFound } from '../lib/errors.js';
import { recordActivity } from './activity.js';
import { changeProject } from './events.js';
import { lockProject } from './projects.js';

/** Statuses that mean work has begun. A waiting task cannot enter them. */
const STARTED = new Set(['IN_PROGRESS', 'IN_REVIEW', 'DONE']);

/** True if following `edges` (task id -> ids it depends on) from one task leads to the other. */
export function reaches(edges, from, to) {
  const seen = new Set();
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.pop();
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(edges.get(id) ?? []));
  }
  return false;
}

/**
 * Refuses to start or finish a task while one it depends on is unfinished. Work that had already
 * begun when the dependency was added may still move between other columns.
 */
export async function assertReady(tx, { id, status: from }, to) {
  if (from === to || !STARTED.has(to) || (STARTED.has(from) && to !== 'DONE')) return;
  const waitingFor = await tx.taskDependency.findFirst({
    where: { taskId: id, dependsOn: { status: { not: 'DONE' } } },
    select: { dependsOn: { select: { title: true } } },
    orderBy: { createdAt: 'asc' },
  });
  if (waitingFor) {
    throw conflict(`This task is waiting for “${waitingFor.dependsOn.title}” to be done first.`);
  }
}

/** The event has no task id because it changes what is shown for both tasks. */
const changed = { type: 'dependencies.changed' };

/** The project lock keeps two simultaneous additions from forming a circle together. */
export const addDependency = (access, dependsOnId) =>
  changeProject(access, changed, async (tx) => {
    const { userId, projectId, taskId } = access;
    await lockProject(tx, projectId);
    const pair = await tx.task.findMany({
      where: { projectId, id: { in: [taskId, dependsOnId] } },
      select: { id: true, title: true },
    });
    const task = pair.find(({ id }) => id === taskId);
    const other = pair.find(({ id }) => id === dependsOnId);
    if (!task) throw notFound('Task not found');
    if (!other) throw invalidField('dependsOnId', 'Choose a task from this project');
    if (taskId === dependsOnId) {
      throw invalidField('dependsOnId', 'A task cannot depend on itself');
    }

    const edges = new Map();
    const existing = await tx.taskDependency.findMany({ where: { task: { projectId } } });
    for (const edge of existing) {
      edges.set(edge.taskId, [...(edges.get(edge.taskId) ?? []), edge.dependsOnId]);
    }
    if (reaches(edges, dependsOnId, taskId)) {
      throw conflict(`“${other.title}” already depends on this task, directly or through others.`);
    }
    const { count } = await tx.taskDependency.createMany({
      data: { taskId, dependsOnId },
      skipDuplicates: true,
    });
    if (count === 0) return;
    await recordActivity(tx, {
      userId,
      projectId,
      taskId,
      action: 'dependency.added',
      metadata: { title: task.title, dependsOn: other.title },
    });
  });

export const removeDependency = (access, dependsOnId) =>
  changeProject(access, changed, async (tx) => {
    const { userId, projectId, taskId, task } = access;
    await lockProject(tx, projectId);
    const edge = await tx.taskDependency.findUnique({
      where: { taskId_dependsOnId: { taskId, dependsOnId } },
      select: { dependsOn: { select: { title: true } } },
    });
    if (!edge) throw notFound('That dependency no longer exists');
    await tx.taskDependency.delete({ where: { taskId_dependsOnId: { taskId, dependsOnId } } });
    await recordActivity(tx, {
      userId,
      projectId,
      taskId,
      action: 'dependency.removed',
      metadata: { title: task.title, dependsOn: edge.dependsOn.title },
    });
  });
