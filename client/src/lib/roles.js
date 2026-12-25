/** Mirrors server/src/lib/permissions.js to hide controls. The API enforces the real rules. */
const RANK = { MEMBER: 1, MANAGER: 2, ADMIN: 3, OWNER: 4 };

export const ROLE_LABELS = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  MEMBER: 'Member',
};

export const canManageMembers = (role) => RANK[role] >= RANK.ADMIN;
export const outranks = (actor, target) => RANK[actor] > RANK[target];
export const rolesBelow = (role) =>
  ['MEMBER', 'MANAGER', 'ADMIN'].filter((candidate) => outranks(role, candidate));
export const canCreateProjects = (role) => RANK[role] >= RANK.MANAGER;
