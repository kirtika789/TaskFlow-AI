import { Router } from 'express';
import { isDatabaseReady } from '../lib/prisma.js';
import { getRedisStatus } from '../lib/redis.js';

export const healthRouter = Router();

/** 503 only when PostgreSQL is down: Redis is optional, so losing it means "degraded". */
healthRouter.get('/', async (_req, res) => {
  const [databaseReady, redis] = await Promise.all([isDatabaseReady(), getRedisStatus()]);
  const status = !databaseReady ? 'unavailable' : redis === 'up' ? 'ok' : 'degraded';
  res.status(databaseReady ? 200 : 503).json({
    data: { status, services: { api: 'up', database: databaseReady ? 'up' : 'down', redis } },
  });
});
