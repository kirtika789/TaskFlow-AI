import { assertDateOrder, formatDay, fromDate, toDate } from '../lib/dates.js';
import { cached } from '../lib/cache.js';
import { conflict, forbidden, invalidField, notFound } from '../lib/errors.js';
import { can } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';
import { describeAccess, visibleProjects, withMemberships } from './access.js';
import { closeProject, revokeProjects } from '../realtime.js';
import { recordActivity } from './activity.js';
import { announceTeam, changeProject, publish } from './events.js';

const memberFields = {
  id: true,
  role: true,
  joinedAt: true,
  user: { select: { id: true, name: true, email: true, avatar: true } },
};

/** Serialises changes to one project's board and people. Other projects are unaffected. */
export const lockProject = (tx, projectId) =>
  tx.$queryRaw`SELECT 1 FROM "Project" WHERE id = ${projectId}::uuid FOR NO KEY UPDATE`;

async function loadTaskCounts(projectIds) {
  const groups = await prisma.task.groupBy({
    by: ['projectId', 'status'],
    where: { projectId: { in: projectIds } },
    _count: true,
  });
  const counts = new Map(projectIds.map((id) => [id, { total: 0, done: 0 }]));
  for (const { projectId, status, _count } of groups) {
    const entry = counts.get(projectId);
    entry.total += _count;
    if (status === 'DONE') entry.done += _count;
  }
  return counts;
}

/** Shown on every project card and the dashboard, so it is cached until a task changes. */
const countTasks = (projectIds) => cached('task-counts', projectIds, loadTaskCounts);

function toProject(project, counts) {
  const { members, team, ...fields } = project;
  const { total, done } = counts.get(project.id);
  return {
    ...fields,
    startDate: fromDate(project.startDate),
    dueDate: fromDate(project.dueDate),
    team: { id: team.id, name: team.name },
    taskCount: total,
    doneCount: done,
    progress: total === 0 ? 0 : Math.round((done / total) * 100),
    permissions: describeAccess(project),
  };
}

export async function listProjects(userId, { teamId, status }) {
  const projects = await prisma.project.findMany({
    where: { ...visibleProjects(userId), teamId, status },
    include: withMemberships(userId),
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
  });
  const counts = await countTasks(projects.map((project) => project.id));
  return projects.map((project) => toProject(project, counts));
}

export async function getProject(projectId, userId) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      ...withMemberships(userId),
      columns: {
        select: { id: true, name: true, status: true },
        orderBy: { position: 'asc' },
      },
    },
  });
  if (!project) throw notFound('Project not found');
  return toProject(project, await countTasks([projectId]));
}

export async function createProject(userId, { teamId, ...input }) {
  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
  });
  if (!membership) throw notFound('Team not found');
  if (!can(membership.role, 'project:create')) {
    throw forbidden('Your role in this team cannot create projects');
  }
  assertDateOrder(input);
  const project = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: {
        ...input,
        startDate: toDate(input.startDate),
        dueDate: toDate(input.dueDate),
        teamId,
        createdBy: userId,
        members: { create: { userId, role: 'LEAD' } },
      },
    });
    await recordActivity(tx, { userId, projectId: created.id, action: 'project.created' });
    return created;
  });
  await announceTeam(teamId);
  return getProject(project.id, userId);
}

const STATUS_LABELS = {
  PLANNING: 'Planning',
  ACTIVE: 'Active',
  ON_HOLD: 'On Hold',
  COMPLETED: 'Completed',
};

/** Only a new status or deadline is worth interrupting people for. */
function describeUpdate(project, { status, dueDate }) {
  const changes = [];
  if (status && status !== project.status) changes.push(`status to ${STATUS_LABELS[status]}`);
  if (dueDate !== undefined && dueDate !== fromDate(project.dueDate)) {
    changes.push(`deadline to ${dueDate ? formatDay(dueDate) : 'none'}`);
  }
  return changes.length > 0 && `changed the ${changes.join(' and ')} in “${project.name}”`;
}

const memberIds = async (tx, projectId) =>
  (await tx.projectMember.findMany({ where: { projectId }, select: { userId: true } })).map(
    (member) => member.userId,
  );

export async function updateProject(access, input) {
  const { userId, projectId, project } = access;
  assertDateOrder(input, project);
  await changeProject(access, { type: 'project.updated' }, async (tx, notify) => {
    await tx.project.update({
      where: { id: projectId },
      data: { ...input, startDate: toDate(input.startDate), dueDate: toDate(input.dueDate) },
    });
    await recordActivity(tx, {
      userId,
      projectId,
      action: 'project.updated',
      metadata: { fields: Object.keys(input) },
    });
    const message = describeUpdate(project, input);
    if (message) {
      const userIds = await memberIds(tx, projectId);
      await notify({ type: 'PROJECT_UPDATED', userIds, message });
    }
  });
  return getProject(projectId, userId);
}

export async function deleteProject(access) {
  const { projectId, project } = access;
  await changeProject(access, { type: 'project.deleted' }, async (tx, notify) => {
    await notify({
      type: 'PROJECT_UPDATED',
      userIds: await memberIds(tx, projectId),
      message: `deleted the project “${project.name}”`,
      projectDeleted: true,
    });
    await tx.project.delete({ where: { id: projectId } });
  });
  closeProject(projectId);
  await announceTeam(project.teamId);
}

export const listProjectMembers = (projectId) =>
  prisma.projectMember.findMany({
    where: { projectId },
    select: memberFields,
    orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
  });

export async function addProjectMember(access, { userId, role }) {
  const { userId: actorId, projectId, project } = access;
  const inTeam = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId: project.teamId, userId } },
  });
  if (!inTeam) throw invalidField('userId', 'Only people in the team can join its projects');
  try {
    return await changeProject(access, { type: 'members.changed' }, async (tx, notify) => {
      const member = await tx.projectMember.create({
        data: { projectId, userId, role },
        select: memberFields,
      });
      await recordActivity(tx, {
        userId: actorId,
        projectId,
        action: 'member.added',
        metadata: { userId, name: member.user.name },
      });
      await notify({
        type: 'PROJECT_UPDATED',
        userIds: [userId],
        message: `added you to “${project.name}”`,
      });
      return member;
    });
  } catch (error) {
    if (error.code === 'P2002') throw conflict('That person is already in this project');
    throw error;
  }
}

async function findProjectMember(tx, projectId, userId) {
  const member = await tx.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: memberFields,
  });
  if (!member) throw notFound('That person is not in this project');
  return member;
}

export async function changeProjectRole(access, userId, role) {
  const { projectId } = access;
  const member = await findProjectMember(prisma, projectId, userId);
  const updated = await prisma.projectMember.update({
    where: { id: member.id },
    data: { role },
    select: memberFields,
  });
  await publish(access, { type: 'members.changed' });
  return updated;
}

/** Their tasks stay on the board but become unassigned. */
export async function removeProjectMember(access, userId) {
  const { userId: actorId, projectId } = access;
  await changeProject(access, { type: 'members.changed' }, async (tx) => {
    await lockProject(tx, projectId);
    const member = await findProjectMember(tx, projectId, userId);
    await tx.projectMember.delete({ where: { id: member.id } });
    await tx.task.updateMany({
      where: { projectId, assigneeId: userId },
      data: { assigneeId: null },
    });
    await recordActivity(tx, {
      userId: actorId,
      projectId,
      action: 'member.removed',
      metadata: { userId, name: member.user.name },
    });
  });
  revokeProjects(userId, [projectId]);
}
