import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { connectRedis, redis } from '../src/lib/redis.js';

export const app = createApp();
export const PASSWORD = 'correct horse 42';

/** Each test file gets its own email domain, so files can run in parallel and clean up. */
export function createSandbox() {
  const domain = `${randomUUID()}.example.test`;
  const email = (name) => `${name}@${domain}`.toLowerCase();
  const mine = { email: { endsWith: `@${domain}` } };

  return {
    email,
    async signUp(name) {
      const agent = request.agent(app);
      const response = await agent
        .post('/api/auth/register')
        .send({ name, email: email(name), password: PASSWORD });
      if (response.status !== 201) throw new Error(JSON.stringify(response.body));
      return Object.assign(agent, { user: response.body.data.user });
    },
    setup: connectRedis,
    async cleanup() {
      await prisma.team.deleteMany({ where: { owner: mine } });
      await prisma.user.deleteMany({ where: mine });
      redis?.disconnect();
      await prisma.$disconnect();
    },
  };
}
