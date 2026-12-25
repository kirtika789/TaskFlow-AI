const RANK = { MEMBER: 1, MANAGER: 2, ADMIN: 3, OWNER: 4 };

const CAPABILITIES = {
  'team:update': ['OWNER'],
  'team:delete': ['OWNER'],
  'team:transfer': ['OWNER'],
  'members:manage': ['OWNER', 'ADMIN'],
};

/** Roles that can be given out. Ownership only changes through a transfer. */
export const ASSIGNABLE_ROLES = ['ADMIN', 'MANAGER', 'MEMBER'];

export const can = (role, capability) => CAPABILITIES[capability].includes(role);

/** People act only on roles below their own, so admins cannot create or remove admins. */
export const outranks = (actorRole, targetRole) => RANK[actorRole] > RANK[targetRole];
