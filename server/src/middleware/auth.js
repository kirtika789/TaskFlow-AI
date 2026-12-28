import { isDemo, isRefusedInDemo } from '../lib/demo.js';
import { forbidden, notFound, unauthorized } from '../lib/errors.js';
import { can } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';
import { endSession, readSession } from '../lib/session.js';
import { parseId } from '../lib/validate.js';

export async function requireAuth(req, res, next) {
  const session = readSession(req);
  const user = session && (await prisma.user.findUnique({ where: { id: session.userId } }));
  if (!user || user.tokenVersion !== session.tokenVersion) {
    endSession(res);
    throw unauthorized();
  }
  if (isDemo(user) && isRefusedInDemo(req)) {
    throw forbidden('This is turned off in the shared demo. Create an account to try it.');
  }
  req.user = user;
  next();
}

/** Loads the caller's membership. Outsiders get a 404, so team ids cannot be probed. */
export async function loadMembership(req, _res, next) {
  const teamId = parseId(req.params.teamId, 'Team not found');
  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: req.user.id } },
  });
  if (!membership) throw notFound('Team not found');
  req.membership = membership;
  next();
}

export const requireCapability = (capability) => (req, _res, next) => {
  if (!can(req.membership.role, capability)) throw forbidden();
  next();
};

/** The browser tab that sent the request, so it is not told about its own change. */
export function getSocketId(req) {
  const id = req.get('X-Socket-Id');
  return id && /^[\w-]{20}$/.test(id) ? id : undefined;
}
