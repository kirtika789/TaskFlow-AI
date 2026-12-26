import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { cached, invalidate } from '../src/lib/cache.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
let owner;
let project;

beforeAll(async () => {
  await sandbox.setup();
  owner = await sandbox.signUp('owner');
  const { team } = (await owner.post('/api/teams').send({ name: 'Crew' })).body.data;
  project = (await owner.post('/api/projects').send({ teamId: team.id, name: 'Apollo' })).body.data
    .project;
});
afterAll(sandbox.cleanup);

it('stores values in Redis with an expiry and loads only what is missing', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  const load = vi.fn(async (ids) => new Map(ids.map((id) => [id, { id }])));
  await cached('test', [a], load);
  const result = await cached('test', [a, b], load);
  expect(load.mock.calls).toEqual([[[a]], [[b]]]);
  expect([result.get(a), result.get(b)]).toEqual([{ id: a }, { id: b }]);
  const ttl = await redis.ttl(`cache:test:${a}:none`);
  expect(ttl).toBeGreaterThan(0);
  expect(ttl).toBeLessThanOrEqual(60);
});

it('does not let a slow reader restore data that was invalidated meanwhile', async () => {
  const id = randomUUID();
  await cached('test', [id], async () => {
    await invalidate('test', id);
    return new Map([[id, 'old']]);
  });
  expect((await cached('test', [id], async () => new Map([[id, 'new']]))).get(id)).toBe('new');
});

it('serves project counts from the cache and refreshes them after every change', async () => {
  const counts = async () => {
    const [entry] = (await owner.get('/api/projects')).body.data.projects;
    return [entry.doneCount, entry.taskCount, entry.progress];
  };
  const add = async (input) =>
    (await owner.post(`/api/projects/${project.id}/tasks`).send(input)).body.data.task;

  const task = await add({ title: 'One' });
  expect(await counts()).toEqual([0, 1, 0]);
  // Written behind the API's back, so an unchanged answer proves it came from Redis.
  await prisma.task.create({
    data: { projectId: project.id, title: 'Hidden', position: 1, createdBy: owner.user.id },
  });
  expect(await counts()).toEqual([0, 1, 0]);

  await owner.post(`/api/tasks/${task.id}/move`).send({ status: 'DONE' });
  expect(await counts()).toEqual([1, 2, 50]);
  await owner.delete(`/api/tasks/${task.id}`);
  expect(await counts()).toEqual([0, 1, 0]);
});
