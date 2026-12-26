import { afterAll, beforeAll, expect, it, vi } from 'vitest';

// Nothing listens on this port. Set before any import reads the configuration.
vi.hoisted(() => {
  process.env.REDIS_URL = 'redis://127.0.0.1:6390';
});

const { createSandbox } = await import('./helpers.js');
const { createLiveServer, join, received, settle } = await import('./live.js');
const { getRedisStatus } = await import('../src/lib/redis.js');

const sandbox = createSandbox();
const live = createLiveServer();
const unhandled = [];
const onUnhandled = (error) => unhandled.push(error);

beforeAll(async () => {
  process.on('unhandledRejection', onUnhandled);
  await sandbox.setup();
  await live.start();
});
afterAll(async () => {
  await live.stop();
  await sandbox.cleanup();
  process.off('unhandledRejection', onUnhandled);
});

it('keeps saving, updating live and removing access while Redis is down', async () => {
  expect(await getRedisStatus()).toBe('down');
  const [owner, member] = [await sandbox.signUp('owner'), await sandbox.signUp('member')];
  const { team } = (await owner.post('/api/teams').send({ name: 'Crew' })).body.data;
  const invite = await owner
    .post(`/api/teams/${team.id}/invitations`)
    .send({ email: member.user.email, role: 'MEMBER' });
  const accepted = await member
    .post('/api/invitations/accept')
    .send({ token: invite.body.data.token });
  expect(accepted.status).toBeLessThan(300);
  const { project } = (await owner.post('/api/projects').send({ teamId: team.id, name: 'P' })).body
    .data;
  const url = `/api/projects/${project.id}`;
  await owner.post(`${url}/members`).send({ userId: member.user.id }).expect(201);

  const socket = await live.connect(member, project.id);
  await owner.post(`${url}/tasks`).send({ title: 'One', assigneeId: member.user.id }).expect(201);
  await received(socket, 'project:changed', { type: 'task.created' });
  await received(socket, 'notification:new', { type: 'TASK_ASSIGNED' });
  expect((await owner.get('/api/projects')).body.data.projects[0].taskCount).toBe(1);

  await owner.delete(`${url}/members/${member.user.id}`).expect(204);
  await received(socket, 'access:changed');
  const before = socket.events.length;
  await owner.post(`${url}/tasks`).send({ title: 'Two' }).expect(201);
  await settle();
  expect(socket.events.length).toBe(before);
  expect(await join(socket, project.id)).toEqual({ ok: false, code: 'NOT_FOUND' });
  expect(unhandled).toEqual([]);
});
