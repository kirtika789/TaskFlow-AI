import { env } from '../config/env.js';
import { notFound } from '../lib/errors.js';
import { buildCalendar } from '../lib/ics.js';
import { prisma } from '../lib/prisma.js';
import { createToken, hashToken } from '../lib/tokens.js';
import { visibleProjects } from './access.js';

const MAX_EVENTS = 1000;

const saveHash = (id, calendarTokenHash) =>
  prisma.user.update({ where: { id }, data: { calendarTokenHash } });

/** Any earlier link stops working. The token is returned once and cannot be read again. */
export async function createFeed(userId) {
  const token = createToken();
  await saveHash(userId, hashToken(token));
  return token;
}

export const removeFeed = (userId) => saveHash(userId, null);

/** Unfinished deadlines: the person's own tasks, and projects they can open right now. */
export async function readFeed(token) {
  const user = await prisma.user.findUnique({
    where: { calendarTokenHash: hashToken(token) },
    select: { id: true },
  });
  if (!user) throw notFound('This calendar link no longer works');
  const active = { ...visibleProjects(user.id), status: { not: 'COMPLETED' } };
  const query = {
    orderBy: [{ dueDate: 'desc' }, { id: 'asc' }],
    take: MAX_EVENTS,
  };
  const [tasks, projects] = await Promise.all([
    prisma.task.findMany({
      where: {
        assigneeId: user.id,
        status: { not: 'DONE' },
        dueDate: { not: null },
        project: active,
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        updatedAt: true,
        projectId: true,
        project: { select: { name: true } },
      },
      ...query,
    }),
    prisma.project.findMany({
      where: { ...active, dueDate: { not: null } },
      select: { id: true, name: true, dueDate: true, updatedAt: true },
      ...query,
    }),
  ]);
  const [site] = env.CLIENT_ORIGIN;
  return buildCalendar('TaskFlow AI', [
    ...projects.map((project) => ({
      id: `project-${project.id}`,
      title: `Project due: ${project.name}`,
      description: 'Project deadline',
      url: `${site}/projects/${project.id}`,
      day: project.dueDate,
      updatedAt: project.updatedAt,
    })),
    ...tasks.map((task) => ({
      id: `task-${task.id}`,
      title: task.title,
      description: `Project: ${task.project.name}`,
      url: `${site}/projects/${task.projectId}?task=${task.id}`,
      day: task.dueDate,
      updatedAt: task.updatedAt,
    })),
  ]);
}
