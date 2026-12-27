import { env } from '../config/env.js';
import { cached } from '../lib/cache.js';
import { fromDate, localDate, toDate } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { visibleProjects } from './access.js';

const WEEKS = 8;
const WEEK_MS = 7 * 24 * 60 * 60_000;
const STATUSES = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

/** Mondays of the last weeks as "YYYY-MM-DD", oldest first, ending with the current week. */
export function recentWeeks(today) {
  const date = toDate(today);
  const monday = date.getTime() - ((date.getUTCDay() + 6) % 7) * (WEEK_MS / 7);
  return Array.from({ length: WEEKS }, (_, i) =>
    fromDate(new Date(monday - (WEEKS - 1 - i) * WEEK_MS)),
  );
}

/**
 * Finished tasks count for whoever finished them, or the assignee if that was not recorded.
 *
 * Raw task counts per project. Cached per project rather than per person, so one entry serves
 * everyone, and what a person sees still depends on the projects they can open.
 */
async function loadStats(projectIds) {
  const today = localDate(new Date());
  const [since] = recentWeeks(today);
  const [groups, weeks] = await Promise.all([
    prisma.$queryRaw`
      SELECT "projectId", status::text, priority::text,
             CASE WHEN status = 'DONE' THEN COALESCE("completedBy", "assigneeId")
                  ELSE "assigneeId" END AS "personId",
             (status <> 'DONE' AND COALESCE("dueDate" < ${today}::date, false)) AS overdue,
             count(*)::int AS count
      FROM "Task" WHERE "projectId" = ANY(${projectIds}::uuid[])
      GROUP BY 1, 2, 3, 4, 5`,
    prisma.$queryRaw`
      SELECT "projectId", kind, to_char(date_trunc('week', at), 'YYYY-MM-DD') AS week,
             count(*)::int AS count
      FROM (
        SELECT "projectId", 'created' AS kind, "createdAt" AT TIME ZONE ${env.APP_TIMEZONE} AS at
        FROM "Task" WHERE "projectId" = ANY(${projectIds}::uuid[])
        UNION ALL
        SELECT "projectId", 'completed', "completedAt" AT TIME ZONE ${env.APP_TIMEZONE}
        FROM "Task" WHERE "projectId" = ANY(${projectIds}::uuid[]) AND "completedAt" IS NOT NULL
      ) AS events
      WHERE at >= ${since}::date
      GROUP BY 1, 2, 3`,
  ]);
  const stats = new Map(projectIds.map((id) => [id, { groups: [], weeks: [] }]));
  for (const { projectId, ...group } of groups) stats.get(projectId).groups.push(group);
  for (const { projectId, ...week } of weeks) stats.get(projectId).weeks.push(week);
  return stats;
}

const percent = (part, whole) => (whole === 0 ? 0 : Math.round((part / whole) * 100));
const zeros = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));

async function summarise(where) {
  const projects = await prisma.project.findMany({
    where,
    select: { id: true, name: true, status: true, dueDate: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const stats = await cached(
    'task-stats',
    projects.map((project) => project.id),
    loadStats,
  );

  const byStatus = zeros(STATUSES);
  const byPriority = zeros(PRIORITIES);
  const people = new Map();
  const weeks = new Map(
    recentWeeks(localDate(new Date())).map((week) => [week, { week, created: 0, completed: 0 }]),
  );
  let overdueTotal = 0;

  const projectRows = projects.map((project) => {
    let taskCount = 0;
    let doneCount = 0;
    const { groups, weeks: projectWeeks } = stats.get(project.id);
    for (const { status, priority, personId, overdue, count } of groups) {
      taskCount += count;
      if (status === 'DONE') doneCount += count;
      if (overdue) overdueTotal += count;
      byStatus[status] += count;
      byPriority[priority] += count;
      const person = people.get(personId) ?? { completed: 0, open: 0, overdue: 0 };
      person[status === 'DONE' ? 'completed' : 'open'] += count;
      if (overdue) person.overdue += count;
      people.set(personId, person);
    }
    for (const { kind, week, count } of projectWeeks) {
      const entry = weeks.get(week);
      if (entry) entry[kind] += count;
    }
    return {
      ...project,
      dueDate: fromDate(project.dueDate),
      taskCount,
      doneCount,
      progress: percent(doneCount, taskCount),
    };
  });

  const unassigned = people.get(null) ?? { completed: 0, open: 0, overdue: 0 };
  people.delete(null);
  const users = await prisma.user.findMany({
    where: { id: { in: [...people.keys()] } },
    select: { id: true, name: true, avatar: true },
  });
  const members = users
    .map((user) => ({ user, ...people.get(user.id) }))
    .sort(
      (a, b) =>
        b.completed - a.completed || b.open - a.open || a.user.name.localeCompare(b.user.name),
    );

  const tasks = projectRows.reduce((sum, project) => sum + project.taskCount, 0);
  return {
    totals: {
      projects: projects.length,
      activeProjects: projects.filter((project) => project.status === 'ACTIVE').length,
      tasks,
      completed: byStatus.DONE,
      pending: tasks - byStatus.DONE,
      overdue: overdueTotal,
      completionRate: percent(byStatus.DONE, tasks),
    },
    byStatus,
    byPriority,
    members,
    unassigned,
    weeks: [...weeks.values()],
    projects: projectRows,
  };
}

/** Everything the person can open, optionally within one team. */
export const getOverview = (userId, { teamId }) =>
  summarise({ ...visibleProjects(userId), teamId });

/** Check access before calling. */
export const getProjectAnalytics = (projectId) => summarise({ id: projectId });
