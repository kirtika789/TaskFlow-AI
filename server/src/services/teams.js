import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { can, outranks } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';
import { closeProject, revokeProjects } from '../realtime.js';
import { announceTeam, publish } from './events.js';

const memberUser = { select: { id: true, name: true, email: true, avatar: true } };

const toTeam = ({ members, _count, ...team }) => ({
  ...team,
  role: members[0].role,
  memberCount: _count.members,
  projectCount: _count.projects,
});

const teamInclude = (userId) => ({
  members: { where: { userId }, select: { role: true } },
  _count: { select: { members: true, projects: true } },
});

export function createTeam(user, data) {
  return prisma.team
    .create({
      data: {
        ...data,
        ownerId: user.id,
        members: { create: { userId: user.id, role: 'OWNER' } },
      },
      include: teamInclude(user.id),
    })
    .then(toTeam);
}

export async function listTeams(userId) {
  const teams = await prisma.team.findMany({
    where: { members: { some: { userId } } },
    include: teamInclude(userId),
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return teams.map(toTeam);
}

export async function getTeam(teamId, userId) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: teamInclude(userId),
  });
  if (!team?.members.length) throw notFound('Team not found');
  return toTeam(team);
}

export const listMembers = (teamId) =>
  prisma.teamMember.findMany({
    where: { teamId },
    select: { id: true, role: true, joinedAt: true, user: memberUser },
    orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
  });

async function findMember(teamId, userId) {
  const member = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
  });
  if (!member) throw notFound('That person is not in this team');
  return member;
}

const projectIdsOf = async (teamId) =>
  (await prisma.project.findMany({ where: { teamId }, select: { id: true } })).map(({ id }) => id);

/** Team roles decide which projects a person can open, so their open pages are checked again. */
async function announceMembers(actor, userId) {
  await announceTeam(actor.teamId, [userId]);
  const projectIds = await projectIdsOf(actor.teamId);
  revokeProjects(userId, projectIds);
  await Promise.all(
    projectIds.map((projectId) =>
      publish({ userId: actor.userId, projectId }, { type: 'members.changed' }),
    ),
  );
}

export async function updateTeam({ teamId, userId }, data) {
  await prisma.team.update({ where: { id: teamId }, data });
  await announceTeam(teamId);
  return getTeam(teamId, userId);
}

export async function deleteTeam({ teamId, userId }) {
  const projectIds = await projectIdsOf(teamId);
  const members = await prisma.teamMember.findMany({ where: { teamId }, select: { userId: true } });
  await prisma.team.delete({ where: { id: teamId } });
  await announceTeam(
    teamId,
    members.map((member) => member.userId),
  );
  for (const projectId of projectIds) {
    await publish({ userId, projectId }, { type: 'project.deleted' });
    closeProject(projectId);
  }
}

export async function changeRole(actor, userId, role) {
  const target = await findMember(actor.teamId, userId);
  if (!outranks(actor.role, target.role) || !outranks(actor.role, role)) {
    throw forbidden('You can only manage roles below your own');
  }
  const member = await prisma.teamMember.update({
    // Repeating the role we checked stops a concurrent promotion from being overwritten.
    where: { id: target.id, role: target.role },
    data: { role },
    select: { id: true, role: true, joinedAt: true, user: memberUser },
  });
  await announceMembers(actor, userId);
  return member;
}

/** Also covers leaving a team. Work stays in its projects but becomes unassigned. */
export async function removeMember(actor, userId) {
  const target = await findMember(actor.teamId, userId);
  if (target.role === 'OWNER') {
    throw conflict('Transfer ownership before the owner leaves the team');
  }
  if (target.userId !== actor.userId) {
    if (!can(actor.role, 'members:manage')) throw forbidden();
    if (!outranks(actor.role, target.role)) {
      throw forbidden('You can only remove people with a role below your own');
    }
  }
  const project = { teamId: actor.teamId };
  await prisma.$transaction([
    prisma.teamMember.delete({ where: { id: target.id, role: target.role } }),
    prisma.projectMember.deleteMany({ where: { userId, project } }),
    prisma.task.updateMany({ where: { assigneeId: userId, project }, data: { assigneeId: null } }),
  ]);
  await announceMembers(actor, userId);
}

export async function transferOwnership(actor, userId) {
  if (userId === actor.userId) throw badRequest('You already own this team');
  const target = await findMember(actor.teamId, userId);
  await prisma.$transaction([
    // The ownerId condition makes a second, simultaneous transfer fail and roll back.
    prisma.team.update({
      where: { id: actor.teamId, ownerId: actor.userId },
      data: { ownerId: userId },
    }),
    prisma.teamMember.update({ where: { id: actor.id }, data: { role: 'ADMIN' } }),
    prisma.teamMember.update({ where: { id: target.id }, data: { role: 'OWNER' } }),
  ]);
  await announceTeam(actor.teamId);
}
