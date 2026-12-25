import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const SESSION_COOKIE = 'taskflow_session';
const LIFETIME_SECONDS = 7 * 24 * 60 * 60;
const claims = { issuer: 'taskflow-ai', audience: 'taskflow-session' };

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/api',
};

export function startSession(res, user) {
  const token = jwt.sign({ ver: user.tokenVersion }, env.JWT_SECRET, {
    ...claims,
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: LIFETIME_SECONDS,
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: LIFETIME_SECONDS * 1000 });
}

export const endSession = (res) => res.clearCookie(SESSION_COOKIE, cookieOptions);

/** Returns null for a missing, expired, altered or foreign token. */
export function readSession(req) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { ...claims, algorithms: ['HS256'] });
    return { userId: payload.sub, tokenVersion: payload.ver };
  } catch {
    return null;
  }
}
