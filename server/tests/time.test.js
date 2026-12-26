import { afterAll, beforeAll, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
beforeAll(sandbox.setup);
afterAll(sandbox.cleanup);

it('stores the exact moment, whatever time zone the database server uses', async () => {
  const createdAt = new Date('2026-12-06T19:00:00.000Z');
  const user = await prisma.user.create({
    data: { name: 'Clock', email: sandbox.email('clock'), passwordHash: 'x', createdAt },
  });
  // Compared as seconds, because reading a date back would hide a shift made while saving.
  const [{ seconds }] = await prisma.$queryRaw`
    SELECT extract(epoch FROM "createdAt")::float8 AS seconds FROM "User" WHERE id = ${user.id}::uuid`;
  expect(new Date(seconds * 1000)).toEqual(createdAt);
  expect(user.createdAt).toEqual(createdAt);
});
