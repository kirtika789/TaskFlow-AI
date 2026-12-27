import { createHash, randomBytes } from 'node:crypto';
import { conflict, forbidden, gone, notFound } from '../lib/errors.js';
import { outranks } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';
import { announceTeam } from './events.js';

const LIFETIME_MS = 7 * 24 * 60 * 60_000;
const publicFields = { id: true, email: true, role: true, expiresAt: true, createdAt: true };

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

/** The raw token is returned once and never stored. Inviting again replaces the old link. */
export async function createInvitation(actor, { email, role }) {
  if (!outranks(actor.role, role))
    throw forbidden('You can only invite people to roles below yours');
  const { teamId } = actor;
  if (await prisma.teamMember.findFirst({ where: { teamId, user: { email } } })) {
    throw conflict('That person is already in this team');
  }
  const token = randomBytes(32).toString('base64url');
  const [, invitation] = await prisma.$transaction([
    prisma.teamInvitation.deleteMany({ where: { teamId, email, acceptedAt: null } }),
    prisma.teamInvitation.create({
      data: {
        teamId,
        email,
        role,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + LIFETIME_MS),
      },
      select: publicFields,
    }),
  ]);
  await announceTeam(teamId);
  return { invitation, token };
}

export const listInvitations = (teamId) =>
  prisma.teamInvitation.findMany({
    where: { teamId, acceptedAt: null, expiresAt: { gt: new Date() } },
    select: publicFields,
    orderBy: { createdAt: 'desc' },
  });

export async function revokeInvitation(actor, id) {
  const invitation = await prisma.teamInvitation.findFirst({
    where: { id, teamId: actor.teamId, acceptedAt: null },
  });
  if (!invitation) throw notFound('Invitation not found');
  if (!outranks(actor.role, invitation.role)) {
    throw forbidden('You can only revoke invitations to roles below yours');
  }
  await prisma.teamInvitation.delete({ where: { id } });
  await announceTeam(actor.teamId);
}

async function findUsable(token) {
  const invitation = await prisma.teamInvitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { team: { select: { id: true, name: true } } },
  });
  if (!invitation) throw notFound('This invitation link is not valid');
  if (invitation.acceptedAt) throw gone('This invitation has already been used');
  if (invitation.expiresAt <= new Date()) throw gone('This invitation has expired');
  return invitation;
}

export async function previewInvitation(token) {
  const { team, email, role, expiresAt } = await findUsable(token);
  return { teamName: team.name, email, role, expiresAt };
}

export async function acceptInvitation(token, user) {
  const { id, team, email, role } = await findUsable(token);
  if (email !== user.email) {
    throw forbidden(`This invitation is for ${email}. Sign in with that account to accept it.`);
  }
  await prisma.$transaction(async (tx) => {
    // Claiming with a condition means two simultaneous requests cannot both succeed.
    const claimed = await tx.teamInvitation.updateMany({
      where: { id, acceptedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw gone('This invitation is no longer available');
    await tx.teamMember.create({ data: { teamId: team.id, userId: user.id, role } });
  });
  await announceTeam(team.id);
  return { teamId: team.id };
}
