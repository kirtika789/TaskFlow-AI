import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { createSandbox } from './helpers.js';

vi.mock('../src/config/env.js', async (load) => {
  const original = await load();
  return { ...original, env: { ...original.env, GEMINI_API_KEY: undefined } };
});

const sandbox = createSandbox();
beforeAll(sandbox.setup);
afterAll(sandbox.cleanup);

it('explains a missing API key without calling Google or faking a result', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const agent = await sandbox.signUp('nokey');
  expect((await agent.get('/api/ai/status')).body.data.configured).toBe(false);
  const response = await agent
    .post('/api/ai/task-breakdown')
    .send({ prompt: 'An online shopping website' });
  expect(response.status).toBe(503);
  expect(response.body.error.code).toBe('AI_NOT_CONFIGURED');
  expect(fetch).not.toHaveBeenCalled();
  expect(await prisma.aIHistory.count({ where: { userId: agent.user.id } })).toBe(0);
});
