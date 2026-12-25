import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

/**
 * Redis is optional. Commands fail fast instead of queueing while it is down, so callers
 * can fall back immediately. The client keeps reconnecting in the background.
 */
export const redis = env.REDIS_URL
  ? new Redis(env.REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 5_000,
      commandTimeout: 2_000,
      retryStrategy: (attempt) => Math.min(attempt * 500, 15_000),
    })
  : null;

let lastState = 'unknown';

if (redis) {
  redis.on('ready', () => {
    if (lastState !== 'up') logger.info('Redis connected');
    lastState = 'up';
  });
  // An error listener is required, otherwise ioredis errors would be unhandled.
  redis.on('error', (error) => {
    if (lastState !== 'down') {
      logger.warn(`Redis unavailable, continuing without it (${error.code ?? error.message})`);
    }
    lastState = 'down';
  });
}

export async function connectRedis() {
  if (!redis) {
    logger.warn('REDIS_URL is not set, running without Redis');
    return;
  }
  // A failure here is already logged above, and retryStrategy keeps trying.
  await redis.connect().catch(() => {});
}

/** @returns {Promise<'up' | 'down' | 'disabled'>} */
export async function getRedisStatus() {
  if (!redis) return 'disabled';
  try {
    return (await redis.ping()) === 'PONG' ? 'up' : 'down';
  } catch {
    return 'down';
  }
}
