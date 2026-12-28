import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { isDemo } from '../lib/demo.js';
import { redis } from '../lib/redis.js';

const RETRY_REDIS_AFTER_MS = 30_000;

function buildLimiter({ name, windowMs, limit, store, options }) {
  return rateLimit({
    ...options,
    windowMs,
    limit,
    store,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again shortly.' },
      }),
    identifier: name,
    // The Redis limiter is created once, on the first request after Redis is ready.
    validate: { creationStack: false },
  });
}

/**
 * Counts in Redis, so limits hold across instances and restarts. While Redis is down it
 * counts in process memory instead: requests are still limited, never blocked or unlimited.
 */
export function createLimiter({ name, windowMs, limit, ...options }) {
  const memoryLimiter = buildLimiter({ name, windowMs, limit, options });
  if (!redis) return memoryLimiter;

  let redisLimiter;
  let retryAt = 0;

  return (req, res, next) => {
    if (redis.status !== 'ready' || Date.now() < retryAt) {
      return memoryLimiter(req, res, next);
    }
    // Created on first use because the store loads its scripts as soon as it is constructed.
    redisLimiter ??= buildLimiter({
      name,
      windowMs,
      limit,
      options,
      store: new RedisStore({
        prefix: `rl:${name}:`,
        sendCommand: (command, ...args) => redis.call(command, ...args),
      }),
    });
    return redisLimiter(req, res, (error) => {
      if (!error) return next();
      redisLimiter = undefined;
      retryAt = Date.now() + RETRY_REDIS_AFTER_MS;
      return memoryLimiter(req, res, next);
    });
  };
}

/** Protects the shared free AI quota from one person using all of it. Needs a signed-in user. */
export const aiLimiter = createLimiter({
  name: 'ai',
  windowMs: 60 * 60_000,
  limit: (req) => (isDemo(req.user) ? 3 : 20),
  keyGenerator: (req) => req.user.id,
});
