import { env } from '../config/env.js';
import { forbidden } from '../lib/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence in addition to the SameSite cookie. Browsers always send Origin on
 * state-changing requests; non-browser clients do not, and carry no ambient cookies.
 */
export function originCheck(req, _res, next) {
  const { origin } = req.headers;
  if (!SAFE_METHODS.has(req.method) && origin && !env.CLIENT_ORIGIN.includes(origin)) {
    throw forbidden('Requests from this site are not allowed');
  }
  next();
}
