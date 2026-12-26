import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const SESSION_COOKIE = 'taskflow_session';
const LIFETIME_SECONDS = 7 * 24 * 60 * 60;
const claims = { issuer: 'taskflow-ai', audience: 'taskflow-session' };

/** Opens one live connection. Short-lived, because unlike the cookie, page scripts can read it. */
const socketClaims = { issuer: 'taskflow-ai', audience: 'taskflow-socket' };
const SOCKET_TOKEN_SECONDS = 60;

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

export const createSocketToken = (user) =>
  jwt.sign({ ver: user.tokenVersion }, env.JWT_SECRET, {
    ...socketClaims,
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: SOCKET_TOKEN_SECONDS,
  });

/** Returns null for a missing, expired, altered or foreign token. */
function verify(token, expected) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { ...expected, algorithms: ['HS256'] });
    return { userId: payload.sub, tokenVersion: payload.ver };
  } catch {
    return null;
  }
}

export const readSession = (req) => verify(req.cookies?.[SESSION_COOKIE], claims);
export const readSocketToken = (token) => verify(token, socketClaims);
