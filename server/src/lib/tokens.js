import { createHash, randomBytes } from 'node:crypto';

/** For secret links. Only the hash is stored, so a copy of the database opens nothing. */
export const createToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
