import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { redis, connectRedis } from '../src/lib/redis.js';
import { createLimiter } from '../src/middleware/rateLimit.js';

beforeAll(connectRedis);
afterAll(() => redis?.disconnect());

function appWithLimit(name) {
  const app = express();
  app.use(createLimiter({ name, windowMs: 10_000, limit: 2 }));
  app.get('/', (_req, res) => res.json({ ok: true }));
  return app;
}

const statuses = async (app, count) => {
  const result = [];
  for (let index = 0; index < count; index += 1) {
    result.push((await request(app).get('/')).status);
  }
  return result;
};

it('shares counts between app instances through Redis', async ({ skip }) => {
  if (redis?.status !== 'ready') skip('Redis is not running');
  const name = `test-${randomUUID()}`;
  expect(await statuses(appWithLimit(name), 2)).toEqual([200, 200]);
  expect(await statuses(appWithLimit(name), 1)).toEqual([429]);
});

it('keeps limiting in memory when Redis goes away', async () => {
  redis?.disconnect();
  expect(await statuses(appWithLimit(`test-${randomUUID()}`), 3)).toEqual([200, 200, 429]);
});
