/** Mirrors server/src/lib/permissions.js to hide controls. The API enforces the real rules. */
const RANK = { MEMBER: 1, MANAGER: 2, ADMIN: 3, OWNER: 4 };

export const ROLE_LABELS = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  MEMBER: 'Member',
};

/** Shown wherever a role is chosen. Describes server/src/lib/permissions.js. */
export const ROLE_HELP = {
  ADMIN: 'Sees and manages every project in the team, and manages its people.',
  MANAGER: 'Sees and manages every project in the team, even without being added to it.',
  MEMBER: 'Sees only the projects they are added to or given a task in.',
};

export const canManageMembers = (role) => RANK[role] >= RANK.ADMIN;
export const outranks = (actor, target) => RANK[actor] > RANK[target];
export const rolesBelow = (role) =>
  ['MEMBER', 'MANAGER', 'ADMIN'].filter((candidate) => outranks(role, candidate));
export const canCreateProjects = (role) => RANK[role] >= RANK.MANAGER;
