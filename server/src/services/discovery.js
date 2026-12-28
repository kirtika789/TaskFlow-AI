import { fromDate, toDate } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { visibleProjects } from './access.js';

const MAX_CALENDAR_TASKS = 1000;
const RESULTS = 6;

/** Unfinished and finished work due between two dates, inclusive. */
export async function getCalendar(userId, { from, to, mine }) {
  const dueDate = { gte: toDate(from), lte: toDate(to) };
  const [tasks, projects] = await Promise.all([
    prisma.task.findMany({
      where: { dueDate, project: visibleProjects(userId), ...(mine && { assigneeId: userId }) },
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        dueDate: true,
        project: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true, avatar: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_CALENDAR_TASKS + 1,
    }),
    prisma.project.findMany({
      where: { dueDate, ...visibleProjects(userId) },
      select: { id: true, name: true, status: true, dueDate: true },
      orderBy: [{ dueDate: 'asc' }, { name: 'asc' }],
    }),
  ]);
  const withDay = (item) => ({ ...item, dueDate: fromDate(item.dueDate) });
  return {
    tasks: tasks.slice(0, MAX_CALENDAR_TASKS).map(withDay),
    projects: projects.map(withDay),
    truncated: tasks.length > MAX_CALENDAR_TASKS,
  };
}

/** Finds projects and tasks by name or description, unfinished tasks first. */
export async function search(userId, q) {
  const matches = { contains: q, mode: 'insensitive' };
  const visible = visibleProjects(userId);
  const [projects, open, done] = await Promise.all([
    prisma.project.findMany({
      where: { AND: [visible, { OR: [{ name: matches }, { description: matches }] }] },
      select: { id: true, name: true, status: true },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: RESULTS,
    }),
    ...[{ not: 'DONE' }, 'DONE'].map((status) =>
      prisma.task.findMany({
        where: {
          status,
          project: visible,
          OR: [{ title: matches }, { description: matches }],
        },
        select: {
          id: true,
          title: true,
          status: true,
          project: { select: { id: true, name: true } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        take: RESULTS,
      }),
    ),
  ]);
  return { projects, tasks: [...open, ...done].slice(0, RESULTS) };
}

/** What a person can choose from when searching: their teams, projects and team mates. */
export async function listSearchOptions(userId) {
  const mine = { members: { some: { userId } } };
  const byName = [{ name: 'asc' }, { id: 'asc' }];
  const [teams, projects, people] = await Promise.all([
    prisma.team.findMany({ where: mine, select: { id: true, name: true }, orderBy: byName }),
    prisma.project.findMany({
      where: visibleProjects(userId),
      select: { id: true, name: true, teamId: true },
      orderBy: byName,
    }),
    prisma.user.findMany({
      where: { teamMemberships: { some: { team: mine } } },
      select: {
        id: true,
        name: true,
        teamMemberships: { where: { team: mine }, select: { teamId: true } },
      },
      orderBy: byName,
    }),
  ]);
  return {
    teams,
    projects: projects.map(({ teamId, ...project }) => ({ ...project, teamIds: [teamId] })),
    people: people.map(({ teamMemberships, ...person }) => ({
      ...person,
      teamIds: teamMemberships.map(({ teamId }) => teamId),
    })),
  };
}
