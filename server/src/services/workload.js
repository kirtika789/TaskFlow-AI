import { fromDate, localDate, toDate } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { visibleProjects } from './access.js';

const SOON_DAYS = 7;
const NONE = { open: 0, overdue: 0, dueSoon: 0, hours: 0, hoursSoon: 0, unestimated: 0 };

/**
 * Unfinished work per team member, counting only projects the viewer can open. `hoursSoon` is
 * what must be finished within a week: overdue work and work due in the next seven days.
 */
export async function getWorkload(teamId, viewer) {
  const today = localDate(new Date(), viewer.timeZone ?? undefined);
  const soon = fromDate(new Date(toDate(today).getTime() + (SOON_DAYS - 1) * 24 * 60 * 60_000));
  const [members, projects] = await Promise.all([
    prisma.teamMember.findMany({
      where: { teamId },
      select: { user: { select: { id: true, name: true, avatar: true } } },
    }),
    prisma.project.findMany({
      where: { ...visibleProjects(viewer.id), teamId },
      select: { id: true },
    }),
  ]);
  const rows = await prisma.$queryRaw`
    SELECT "assigneeId",
           count(*)::int AS open,
           (count(*) FILTER (WHERE "dueDate" < ${today}::date))::int AS overdue,
           (count(*) FILTER (WHERE "dueDate" BETWEEN ${today}::date AND ${soon}::date))::int
             AS "dueSoon",
           COALESCE(sum("estimatedHours"), 0)::float AS hours,
           COALESCE(sum("estimatedHours") FILTER (WHERE "dueDate" <= ${soon}::date), 0)::float
             AS "hoursSoon",
           (count(*) FILTER (WHERE "estimatedHours" IS NULL))::int AS unestimated
    FROM "Task"
    WHERE status <> 'DONE' AND "projectId" = ANY(${projects.map(({ id }) => id)}::uuid[])
    GROUP BY 1`;
  const byPerson = new Map(rows.map(({ assigneeId, ...counts }) => [assigneeId, counts]));
  return {
    members: members
      .map(({ user }) => ({ user, ...(byPerson.get(user.id) ?? NONE) }))
      .sort(
        (a, b) =>
          b.hoursSoon - a.hoursSoon || b.open - a.open || a.user.name.localeCompare(b.user.name),
      ),
    unassigned: byPerson.get(null) ?? NONE,
  };
}
