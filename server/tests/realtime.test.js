import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { createSandbox, PASSWORD } from './helpers.js';
import { createLiveServer, join, received, settle, waitFor } from './live.js';

const sandbox = createSandbox();
const live = createLiveServer();
const people = {};
let team;
let project;
let url;

const id = (name) => people[name].user.id;

beforeAll(async () => {
  await sandbox.setup();
  await live.start();
  for (const name of ['owner', 'manager', 'member', 'outsider']) {
    people[name] = await sandbox.signUp(name);
  }
});
afterAll(async () => {
  await live.stop();
  await sandbox.cleanup();
});

beforeEach(async () => {
  team = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data.team;
  await prisma.teamMember.createMany({
    data: [
      { teamId: team.id, userId: id('manager'), role: 'MANAGER' },
      { teamId: team.id, userId: id('member') },
    ],
  });
  project = (await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Apollo' }))
    .body.data.project;
  url = `/api/projects/${project.id}`;
  await prisma.projectMember.create({ data: { projectId: project.id, userId: id('member') } });
});

const addTask = async (input = {}) =>
  (await people.owner.post(`${url}/tasks`).send({ title: 'Plan', ...input })).body.data.task;

describe('signing in to live updates', () => {
  const refused = (token) =>
    new Promise((resolve, reject) => {
      const socket = live.open(token);
      socket.once('connect_error', (error) => resolve(error.message));
      socket.once('connect', () => reject(new Error('connected')));
    });

  it('needs a signed-in person to get a token', async () => {
    const response = await people.owner.get('/api/auth/socket-token');
    expect(response.headers['cache-control']).toBe('no-store');
    const { iat, exp } = jwt.decode(response.body.data.token);
    expect(exp - iat).toBe(60);
  });

  it('refuses missing, made-up, expired and outdated tokens, and session cookies', async () => {
    const sign = (payload, options) =>
      jwt.sign(payload, env.JWT_SECRET, {
        issuer: 'taskflow-ai',
        audience: 'taskflow-socket',
        subject: id('owner'),
        expiresIn: 60,
        ...options,
      });
    const tokens = [
      undefined,
      'nonsense',
      { nested: true },
      sign({ ver: 0 }, { expiresIn: -10 }),
      sign({ ver: 99 }),
      sign({ ver: 0 }, { audience: 'taskflow-session' }),
    ];
    expect(await Promise.all(tokens.map(refused))).toEqual(tokens.map(() => 'UNAUTHORIZED'));
  });

  it('disconnects open pages when the password changes', async () => {
    const person = await sandbox.signUp('changer');
    const socket = await live.connect(person);
    await person
      .put('/api/auth/me/password')
      .send({ currentPassword: PASSWORD, newPassword: 'another horse 43' })
      .expect(200);
    await waitFor(() => socket.disconnected, 'disconnect');
  });
});

describe('project rooms', () => {
  it('lets in only people who can open the project', async () => {
    const [manager, member, outsider] = await Promise.all(
      ['manager', 'member', 'outsider'].map((name) => live.connect(people[name])),
    );
    expect(await join(manager, project.id)).toEqual({ ok: true });
    expect(await join(member, project.id)).toEqual({ ok: true });
    expect(await join(outsider, project.id)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await join(outsider, 'not-an-id')).toMatchObject({ ok: false });
    expect(await join(outsider, { any: 'thing' })).toMatchObject({ ok: false });

    const task = await addTask();
    await received(member, 'project:changed', { type: 'task.created', taskId: task.id });
    await received(manager, 'project:changed', { type: 'task.created' });
    await settle();
    expect(outsider.events).toEqual([]);
  });

  it('sends what changed but never its content', async () => {
    const socket = await live.connect(people.member, project.id);
    await addTask({ title: 'Secret plan' });
    const event = await received(socket, 'project:changed');
    expect(Object.keys(event).sort()).toEqual(['actorId', 'name', 'projectId', 'taskId', 'type']);
  });

  it('follows one project at a time and stops when asked', async () => {
    const other = (await people.owner.post('/api/projects').send({ teamId: team.id, name: 'B' }))
      .body.data.project;
    const socket = await live.connect(people.manager, project.id);
    // Sent together: the last one wins.
    await Promise.all([join(socket, project.id), join(socket, other.id)]);
    await addTask();
    await people.owner.post(`/api/projects/${other.id}/tasks`).send({ title: 'In B' });
    await received(socket, 'project:changed', { projectId: other.id });
    socket.emit('project:leave');
    await settle();
    await people.owner.post(`/api/projects/${other.id}/tasks`).send({ title: 'Later' });
    await settle();
    expect(socket.events.filter((event) => event.name === 'project:changed')).toHaveLength(1);
  });

  it('announces every kind of change', async () => {
    const socket = await live.connect(people.member, project.id);
    const task = await addTask();
    const taskUrl = `/api/tasks/${task.id}`;
    const { owner } = people;
    await owner.patch(taskUrl).send({ title: 'Renamed' });
    await owner.post(`${taskUrl}/move`).send({ status: 'TODO' });
    await owner.post(`${taskUrl}/subtasks`).send({ title: 'Step' });
    const comment = (await owner.post(`${taskUrl}/comments`).send({ content: 'Hi' })).body.data;
    await owner.delete(`${taskUrl}/comments/${comment.comment.id}`);
    await owner.delete(taskUrl);
    await owner.patch(url).send({ status: 'ACTIVE' });
    await owner.post(`${url}/members`).send({ userId: id('manager') });
    await waitFor(
      () => socket.events.filter((event) => event.name === 'project:changed').length >= 9,
      'nine events',
    );
    const changes = socket.events.filter((event) => event.name === 'project:changed');
    expect(changes.map((event) => event.type)).toEqual([
      'task.created',
      'task.updated',
      'task.moved',
      'subtask.changed',
      'comment.created',
      'comment.deleted',
      'task.deleted',
      'project.updated',
      'members.changed',
    ]);
  });

  it('does not echo a change to the tab that made it', async () => {
    const [mine, other] = await Promise.all([
      live.connect(people.owner, project.id),
      live.connect(people.owner, project.id),
    ]);
    await people.owner.post(`${url}/tasks`).set('X-Socket-Id', mine.id).send({ title: 'Mine' });
    await received(other, 'project:changed');
    await settle();
    expect(mine.events).toEqual([]);
  });

  it('says nothing when a change is refused', async () => {
    const socket = await live.connect(people.owner, project.id);
    await people.member.post(`${url}/tasks`).send({ title: 'No' }).expect(403);
    await people.owner.post(`${url}/tasks`).send({ title: '' }).expect(400);
    await settle();
    expect(socket.events).toEqual([]);
  });
});

describe('changes for people on other pages', () => {
  const heard = (socket) => socket.events.filter((event) => event.name === 'work:changed');

  it('reach everyone who can open the project, and nobody else', async () => {
    const teammate = await sandbox.signUp(`teammate-${team.id}`);
    await prisma.teamMember.create({ data: { teamId: team.id, userId: teammate.user.id } });
    const [manager, member, outsider, notInProject] = await Promise.all(
      [people.manager, people.member, people.outsider, teammate].map((person) =>
        live.connect(person),
      ),
    );
    await addTask({ title: 'Secret plan' });
    for (const socket of [manager, member]) {
      expect(await received(socket, 'work:changed')).toEqual({
        name: 'work:changed',
        projectId: project.id,
      });
    }
    await settle();
    expect(outsider.events).toEqual([]);
    expect(notInProject.events).toEqual([]);
  });

  it('stop when someone leaves the project', async () => {
    const socket = await live.connect(people.member);
    await people.owner.delete(`${url}/members/${id('member')}`).expect(204);
    await received(socket, 'access:changed');
    await addTask();
    await settle();
    expect(heard(socket)).toEqual([]);
  });

  it('skip the tab that made the change', async () => {
    const [mine, other] = await Promise.all([
      live.connect(people.owner),
      live.connect(people.owner),
    ]);
    await people.owner.post(`${url}/tasks`).set('X-Socket-Id', mine.id).send({ title: 'Mine' });
    await received(other, 'work:changed');
    await settle();
    expect(heard(mine)).toEqual([]);
  });
});

describe('losing access', () => {
  const nothingMore = async (socket) => {
    await received(socket, 'access:changed');
    const before = socket.events.filter((event) => event.name === 'project:changed').length;
    await addTask();
    await settle();
    const after = socket.events.filter((event) => event.name === 'project:changed').length;
    expect(after).toBe(before);
    expect(await join(socket, project.id)).toEqual({ ok: false, code: 'NOT_FOUND' });
  };

  it('takes effect at once when someone leaves the project', async () => {
    const socket = await live.connect(people.member, project.id);
    await people.owner.delete(`${url}/members/${id('member')}`).expect(204);
    await nothingMore(socket);
  });

  it('takes effect at once when someone leaves the team', async () => {
    const socket = await live.connect(people.member, project.id);
    await people.owner.delete(`/api/teams/${team.id}/members/${id('member')}`).expect(204);
    await nothingMore(socket);
  });

  it('takes effect at once when a manager becomes a member', async () => {
    const socket = await live.connect(people.manager, project.id);
    await people.owner
      .patch(`/api/teams/${team.id}/members/${id('manager')}`)
      .send({ role: 'MEMBER' })
      .expect(200);
    await nothingMore(socket);
  });

  it.each([
    ['project', () => url],
    ['team', () => `/api/teams/${team.id}`],
  ])('tells open pages when the %s is deleted', async (_what, target) => {
    const socket = await live.connect(people.member, project.id);
    await people.owner.delete(target()).expect(204);
    await received(socket, 'project:changed', { type: 'project.deleted' });
  });
});

describe('live notifications', () => {
  it('reach only the person they are for, on whatever page they have open', async () => {
    const [member, manager] = await Promise.all([
      live.connect(people.member),
      live.connect(people.manager, project.id),
    ]);
    const task = await addTask({ assigneeId: id('member') });
    const event = await received(member, 'notification:new', { type: 'TASK_ASSIGNED' });
    expect(event).toMatchObject({
      message: 'owner assigned you “Plan”',
      relatedTaskId: task.id,
      isRead: false,
    });
    await settle();
    expect(manager.events.some((entry) => entry.name === 'notification:new')).toBe(false);

    const read = await people.member.patch(`/api/notifications/${event.id}/read`).expect(200);
    await received(member, 'notifications:read', read.body.data);
  });
});

describe('team changes', () => {
  it('reach every member, and people who were just removed, but nobody else', async () => {
    const [manager, member, outsider] = await Promise.all(
      ['manager', 'member', 'outsider'].map((name) => live.connect(people[name])),
    );
    const teamUrl = `/api/teams/${team.id}`;
    const count = (socket) =>
      socket.events.filter((event) => event.name === 'team:changed' && event.teamId === team.id)
        .length;
    const { owner } = people;
    const actions = [
      () => owner.patch(teamUrl).send({ name: 'Crew 2' }),
      () => owner.post(`${teamUrl}/invitations`).send({ email: 'x@example.test', role: 'MEMBER' }),
      () => owner.post('/api/projects').send({ teamId: team.id, name: 'New' }),
      () => owner.patch(`${teamUrl}/members/${id('manager')}`).send({ role: 'ADMIN' }),
      () => owner.delete(`${teamUrl}/members/${id('member')}`),
    ];
    for (const [done, act] of actions.entries()) {
      expect((await act()).status).toBeLessThan(300);
      await waitFor(() => count(manager) === done + 1 && count(member) === done + 1, 'team event');
    }
    expect(manager.events.find((event) => event.name === 'team:changed')).toEqual({
      name: 'team:changed',
      teamId: team.id,
    });
    await owner.delete(teamUrl).expect(204);
    await waitFor(() => count(manager) === actions.length + 1, 'team deletion');
    await settle();
    expect(count(member)).toBe(actions.length);
    expect(outsider.events).toEqual([]);
  });
});
