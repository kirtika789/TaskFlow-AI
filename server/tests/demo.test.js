import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_DOMAIN } from '../src/lib/demo.js';
import { prisma } from '../src/lib/prisma.js';
import { deleteExpiredDemos } from '../src/services/demo.js';
import { app, createSandbox, PASSWORD } from './helpers.js';

const sandbox = createSandbox();
const started = [];

async function startDemo() {
  const agent = request.agent(app);
  const { user } = (await agent.post('/api/auth/demo').expect(200)).body.data;
  started.push(user.email.slice('guest-'.length));
  return Object.assign(agent, { user });
}
const everyone = () => ({ OR: started.map((ending) => ({ email: { endsWith: ending } })) });
const projectsOf = async (agent) =>
  (await agent.get('/api/projects').expect(200)).body.data.projects;

beforeAll(sandbox.setup);
afterAll(async () => {
  await prisma.team.deleteMany({ where: { owner: everyone() } });
  await prisma.user.deleteMany({ where: everyone() });
  await sandbox.cleanup();
});

describe('demo', () => {
  it('signs a visitor in to sample data that fills every page', async () => {
    const guest = await startDemo();
    expect(guest.user).toMatchObject({ name: 'Guest', isDemo: true });
    const projects = await projectsOf(guest);
    expect(projects.map(({ name }) => name).sort()).toEqual([
      'Customer survey',
      'Online store launch',
    ]);
    const { analytics } = (await guest.get('/api/analytics/overview').expect(200)).body.data;
    expect(analytics.totals).toMatchObject({ projects: 2, tasks: 19, completed: 8, overdue: 1 });
    expect(analytics.weeks.filter((week) => week.completed > 0).length).toBeGreaterThan(3);
    const notifications = (await guest.get('/api/notifications').expect(200)).body.data;
    expect(JSON.stringify(notifications)).toContain('Ben Carter commented on');
  });

  it('is the same for every visitor, even when two arrive at once', async () => {
    await prisma.team.deleteMany({ where: { owner: everyone() } });
    await prisma.user.deleteMany({ where: everyone() });
    const [first, second] = await Promise.all([startDemo(), startDemo()]);
    expect(second.user.id).toBe(first.user.id);
    expect((await startDemo()).user.id).toBe(first.user.id);
    expect(await projectsOf(second)).toHaveLength(2);
  });

  it('lets visitors move tasks but not remove data or reach real accounts', async () => {
    const guest = await startDemo();
    const [project] = await projectsOf(guest);
    const { tasks } = (await guest.get('/api/tasks').expect(200)).body.data;
    const { teams } = (await guest.get('/api/teams').expect(200)).body.data;
    await guest.patch(`/api/tasks/${tasks[0].id}`).send({ priority: 'LOW' }).expect(200);
    await guest.delete(`/api/projects/${project.id}`).expect(403);
    await guest.delete(`/api/tasks/${tasks[0].id}`).expect(403);
    await guest
      .post(`/api/teams/${teams[0].id}/invitations`)
      .send({ email: 'someone@example.com', role: 'ADMIN' })
      .expect(403);
    await guest.post('/api/invitations/accept').send({ token: 'x' }).expect(403);
    await guest.patch('/api/auth/me').send({ name: 'Changed' }).expect(403);
    expect(await projectsOf(guest)).toHaveLength(2);
  });

  it('cannot use shared file storage', async () => {
    const guest = await startDemo();
    const { tasks } = (await guest.get('/api/tasks').expect(200)).body.data;
    await guest
      .post(`/api/tasks/${tasks[0].id}/attachments`)
      .query({ name: 'a.txt' })
      .type('application/octet-stream')
      .send(Buffer.from('a'))
      .expect(403);
  });

  it('has no password, and its address cannot be registered', async () => {
    const { user } = await startDemo();
    const login = { email: user.email, password: '!' };
    await request(app).post('/api/auth/login').send(login).expect(401);
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'X', email: `x${DEMO_DOMAIN}`, password: PASSWORD })
      .expect(400);
  });

  it('is replaced after a day, and nothing else is deleted', async () => {
    const old = await startDemo();
    const real = await sandbox.signUp('real');
    expect(real.user.isDemo).toBe(false);
    const { team } = (await real.post('/api/teams').send({ name: 'Mine' })).body.data;
    const [{ id: oldProject }] = await projectsOf(old);
    const longAgo = new Date(Date.now() - 25 * 60 * 60_000);
    await prisma.user.updateMany({
      where: {
        OR: [{ id: real.user.id }, { email: { endsWith: old.user.email.slice('guest-'.length) } }],
      },
      data: { createdAt: longAgo },
    });

    const fresh = await startDemo();
    expect(fresh.user.id).not.toBe(old.user.id);
    expect(await deleteExpiredDemos()).toBe(4);
    await old.get('/api/auth/me').expect(401);
    expect(await prisma.project.count({ where: { id: oldProject } })).toBe(0);
    expect(await projectsOf(fresh)).toHaveLength(2);
    await real.get(`/api/teams/${team.id}`).expect(200);
  });
});
