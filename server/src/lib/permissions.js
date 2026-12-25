const RANK = { MEMBER: 1, MANAGER: 2, ADMIN: 3, OWNER: 4 };

const CAPABILITIES = {
  'team:update': ['OWNER'],
  'team:delete': ['OWNER'],
  'team:transfer': ['OWNER'],
  'members:manage': ['OWNER', 'ADMIN'],
  'project:create': ['OWNER', 'ADMIN', 'MANAGER'],
  /** See and manage every project in the team, without being added to it. */
  'project:manage': ['OWNER', 'ADMIN', 'MANAGER'],
  'project:delete': ['OWNER', 'ADMIN'],
};

/** Roles that can be given out. Ownership only changes through a transfer. */
export const ASSIGNABLE_ROLES = ['ADMIN', 'MANAGER', 'MEMBER'];

export const rolesWith = (capability) => CAPABILITIES[capability];
export const can = (role, capability) => CAPABILITIES[capability].includes(role);

/** People act only on roles below their own, so admins cannot create or remove admins. */
export const outranks = (actorRole, targetRole) => RANK[actorRole] > RANK[targetRole];
