import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { connectRedis, redis } from '../src/lib/redis.js';

const app = createApp();

beforeAll(connectRedis);
afterAll(async () => {
  redis?.disconnect();
  await prisma.$disconnect();
});

describe('API foundation', () => {
  it('reports live database status', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.data.services).toMatchObject({ api: 'up', database: 'up' });
  });

  it('has a health check that does not need the database', async () => {
    const response = await request(app).get('/api/health/live');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { status: 'ok' } });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const response = await request(app).get('/api/nope');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects malformed JSON without leaking internals', async () => {
    const response = await request(app)
      .post('/api/nope')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON' },
    });
  });

  it('only allows configured browser origins', async () => {
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    const other = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('database constraints', () => {
  it('prevents duplicate team memberships and cascades team deletion', async () => {
    const user = await prisma.user.create({
      data: { name: 'Schema Test', email: `schema-${Date.now()}@example.test`, passwordHash: 'x' },
    });
    try {
      const team = await prisma.team.create({
        data: {
          name: 'Schema Team',
          ownerId: user.id,
          members: { create: { userId: user.id, role: 'OWNER' } },
        },
      });
      await expect(
        prisma.teamMember.create({ data: { teamId: team.id, userId: user.id } }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await prisma.team.delete({ where: { id: team.id } });
      expect(await prisma.teamMember.count({ where: { userId: user.id } })).toBe(0);
    } finally {
      await prisma.team.deleteMany({ where: { ownerId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
