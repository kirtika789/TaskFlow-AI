import { notFound } from '../lib/errors.js';
import { can, rolesWith } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';

/** Projects a person may open. Team membership is always required. */
export const visibleProjects = (userId) => ({
  OR: [
    { team: { members: { some: { userId, role: { in: rolesWith('project:manage') } } } } },
    { team: { members: { some: { userId } } }, members: { some: { userId } } },
  ],
});

/** Everyone who may open the project: the same rule as visibleProjects, from the other side. */
export async function listViewerIds(projectId) {
  const people = await prisma.teamMember.findMany({
    where: {
      team: { projects: { some: { id: projectId } } },
      OR: [
        { role: { in: rolesWith('project:manage') } },
        { user: { projectMemberships: { some: { projectId } } } },
      ],
    },
    select: { userId: true },
  });
  return people.map((person) => person.userId);
}

const withMemberships = (userId) => ({
  team: {
    select: { id: true, name: true, members: { where: { userId }, select: { role: true } } },
  },
  members: { where: { userId }, select: { role: true } },
});

export function describeAccess(project) {
  const teamRole = project.team.members[0]?.role;
  const projectRole = project.members[0]?.role;
  if (!teamRole) return null;
  const canManage = can(teamRole, 'project:manage') || projectRole === 'LEAD';
  if (!canManage && !projectRole) return null;
  return { canManage, canDelete: can(teamRole, 'project:delete') };
}

/** Everything a person may not see is reported as missing. */
export async function getProjectAccess(projectId, userId) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: withMemberships(userId),
  });
  const access = project && describeAccess(project);
  if (!access) throw notFound('Project not found');
  return { userId, projectId, project, ...access };
}

export async function getTaskAccess(taskId, userId) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: { include: withMemberships(userId) } },
  });
  const access = task && describeAccess(task.project);
  if (!access) throw notFound('Task not found');
  return {
    userId,
    taskId,
    projectId: task.projectId,
    task,
    project: task.project,
    ...access,
    canContribute: access.canManage || task.assigneeId === userId,
  };
}

export { withMemberships };
