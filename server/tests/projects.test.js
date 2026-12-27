import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { app, createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
let team;
let project;
let url;

const id = (name) => people[name].user.id;

/** lead and member are plain team members; only their project roles differ. */
beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'admin', 'manager', 'lead', 'member', 'teammate', 'outsider']) {
    people[name] = await sandbox.signUp(name);
  }
  team = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data.team;
  const roles = { admin: 'ADMIN', manager: 'MANAGER' };
  await prisma.teamMember.createMany({
    data: ['admin', 'manager', 'lead', 'member', 'teammate'].map((name) => ({
      teamId: team.id,
      userId: id(name),
      role: roles[name] ?? 'MEMBER',
    })),
  });
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  const response = await people.manager
    .post('/api/projects')
    .send({ teamId: team.id, name: 'Apollo' });
  project = response.body.data.project;
  url = `/api/projects/${project.id}`;
  await prisma.projectMember.createMany({
    data: [
      { projectId: project.id, userId: id('lead'), role: 'LEAD' },
      { projectId: project.id, userId: id('member') },
    ],
  });
});

async function expectStatuses(expected, send) {
  const actual = {};
  for (const name of Object.keys(expected)) actual[name] = (await send(people[name], name)).status;
  expect(actual).toEqual(expected);
}

const addTask = async (input, agent = people.manager) =>
  (await agent.post(`${url}/tasks`).send(input)).body.data.task;
const board = async () => (await people.manager.get(`${url}/tasks`)).body.data.tasks;
const column = async (status) =>
  (await board()).filter((task) => task.status === status).map((task) => task.title);

describe('project permissions', () => {
  it('decides who can create projects', () =>
    expectStatuses(
      { owner: 201, admin: 201, manager: 201, lead: 403, member: 403, outsider: 404 },
      (agent) => agent.post('/api/projects').send({ teamId: team.id, name: 'New' }),
    ));

  it('decides who can open a project and its tasks', async () => {
    const expected = {
      owner: 200,
      admin: 200,
      manager: 200,
      lead: 200,
      member: 200,
      teammate: 404,
      outsider: 404,
    };
    await expectStatuses(expected, (agent) => agent.get(url));
    await expectStatuses(expected, (agent) => agent.get(`${url}/tasks`));
    await expectStatuses(expected, (agent) => agent.get(`${url}/members`));
    expect((await request(app).get(url)).status).toBe(401);
    expect((await people.owner.get('/api/projects/nope')).status).toBe(404);
  });

  it('lists only the projects a person may open', async () => {
    const sees = async (name) =>
      (await people[name].get(`/api/projects?teamId=${team.id}`)).body.data.projects.some(
        (item) => item.id === project.id,
      );
    expect(await sees('owner')).toBe(true);
    expect(await sees('member')).toBe(true);
    expect(await sees('teammate')).toBe(false);
    expect(await sees('outsider')).toBe(false);
  });

  it('decides who can edit and delete', async () => {
    await expectStatuses(
      { owner: 200, admin: 200, manager: 200, lead: 200, member: 403, teammate: 404 },
      (agent) => agent.patch(url).send({ status: 'ACTIVE' }),
    );
    await expectStatuses({ manager: 403, lead: 403, member: 403, teammate: 404, admin: 204 }, (a) =>
      a.delete(url),
    );
    expect((await people.owner.get(url)).status).toBe(404);
  });

  it('manages people, only from the same team', async () => {
    const add = (agent, name) => agent.post(`${url}/members`).send({ userId: id(name) });
    expect((await add(people.member, 'teammate')).status).toBe(403);
    expect((await add(people.lead, 'outsider')).status).toBe(400);
    expect((await add(people.lead, 'teammate')).status).toBe(201);
    expect((await add(people.lead, 'teammate')).status).toBe(409);
    expect((await people.teammate.get(url)).status).toBe(200);

    const task = await addTask({ title: 'Theirs', assigneeId: id('teammate') });
    expect((await people.lead.delete(`${url}/members/${id('teammate')}`)).status).toBe(204);
    expect((await people.teammate.get(url)).status).toBe(404);
    expect((await people.lead.get(`/api/tasks/${task.id}`)).body.data.task.assignee).toBeNull();
  });
});

describe('project details', () => {
  it('validates input and compares dates with stored values', async () => {
    const patch = (body) => people.manager.patch(url).send(body);
    expect((await patch({ name: '' })).status).toBe(400);
    expect((await patch({ status: 'NOPE' })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
    expect((await patch({ dueDate: '2027-02-30' })).status).toBe(400);
    const saved = await patch({ startDate: '2027-03-10', dueDate: '2027-03-20' });
    expect(saved.body.data.project).toMatchObject({
      startDate: '2027-03-10',
      dueDate: '2027-03-20',
    });
    const early = await patch({ dueDate: '2027-03-01' });
    expect(early.status).toBe(400);
    expect(early.body.error.details[0].field).toBe('dueDate');
    expect((await patch({ startDate: null, dueDate: '2027-03-01' })).status).toBe(200);
  });

  it('leaves fields alone when they are not sent', async () => {
    await people.manager.patch(url).send({ status: 'ACTIVE', priority: 'URGENT' });
    const renamed = await people.manager.patch(url).send({ name: 'Renamed' });
    expect(renamed.body.data.project).toMatchObject({ status: 'ACTIVE', priority: 'URGENT' });
  });

  it('calculates progress from tasks', async () => {
    expect(project).toMatchObject({ progress: 0, taskCount: 0 });
    for (const status of ['DONE', 'TODO', 'TODO']) await addTask({ title: status, status });
    const updated = (await people.manager.get(url)).body.data.project;
    expect(updated).toMatchObject({ progress: 33, taskCount: 3, doneCount: 1 });
  });
});

describe('tasks', () => {
  it('decides who can create and delete them', async () => {
    await expectStatuses({ manager: 201, lead: 201, member: 403, teammate: 404 }, (agent) =>
      agent.post(`${url}/tasks`).send({ title: 'T' }),
    );
    const task = await addTask({ title: 'Own', assigneeId: id('member') });
    await expectStatuses({ teammate: 404, member: 403, lead: 204 }, (agent) =>
      agent.delete(`/api/tasks/${task.id}`),
    );
  });

  it('lets assignees update progress but not planning', async () => {
    const own = await addTask({ title: 'Own', assigneeId: id('member') });
    const other = await addTask({ title: 'Other' });
    const patch = (task, body) => people.member.patch(`/api/tasks/${task.id}`).send(body);
    expect((await patch(own, { status: 'IN_PROGRESS', estimatedHours: 2.5 })).status).toBe(200);
    expect((await patch(own, { title: 'Hacked' })).status).toBe(403);
    expect((await patch(own, { assigneeId: null })).status).toBe(403);
    expect((await patch(own, { status: 'DONE', dueDate: '2027-01-01' })).status).toBe(403);
    expect((await patch(other, { status: 'DONE' })).status).toBe(403);
    const move = (task) =>
      people.member.post(`/api/tasks/${task.id}/move`).send({ status: 'DONE' });
    expect((await move(other)).status).toBe(403);
    expect((await move(own)).status).toBe(200);
  });

  it('assigns anyone in the team, adding them to the project once', async () => {
    const create = (name, agent = people.manager) =>
      agent.post(`${url}/tasks`).send({ title: 'T', assigneeId: id(name) });
    const roleOf = async (name) => {
      const { members } = (await people.manager.get(`${url}/members`)).body.data;
      return members.find((member) => member.user.id === id(name))?.role;
    };
    expect((await create('outsider')).status).toBe(400);
    expect(await roleOf('outsider')).toBeUndefined();

    expect((await people.teammate.get(url)).status).toBe(404);
    const results = await Promise.all([create('teammate'), create('teammate')]);
    expect(results.map((result) => result.status)).toEqual([201, 201]);
    expect(await roleOf('teammate')).toBe('CONTRIBUTOR');
    expect((await people.teammate.get(url)).status).toBe(200);
    const added = { projectId: project.id, action: 'member.added' };
    expect(await prisma.activityLog.count({ where: added })).toBe(1);

    expect((await create('lead')).status).toBe(201);
    expect(await roleOf('lead')).toBe('LEAD');
  });

  it('adds a new assignee when a task is edited, but only for managers', async () => {
    const task = await addTask({ title: 'T', assigneeId: id('member') });
    const assign = (agent, name) =>
      agent.patch(`/api/tasks/${task.id}`).send({ assigneeId: id(name) });
    expect((await assign(people.member, 'teammate')).status).toBe(403);
    expect((await assign(people.lead, 'outsider')).status).toBe(400);
    expect((await people.teammate.get(url)).status).toBe(404);
    expect((await assign(people.lead, 'teammate')).status).toBe(200);
    expect((await people.teammate.get(url)).status).toBe(200);
    const told = { userId: id('teammate'), relatedTaskId: task.id, type: 'TASK_ASSIGNED' };
    expect(await prisma.notification.count({ where: told })).toBe(1);
  });

  it('validates fields', async () => {
    const create = async (body) =>
      (await people.manager.post(`${url}/tasks`).send({ title: 'T', ...body })).status;
    expect(await create({ title: ' ' })).toBe(400);
    expect(await create({ priority: 'MAX' })).toBe(400);
    expect(await create({ estimatedHours: -1 })).toBe(400);
    expect(await create({ dueDate: 'tomorrow' })).toBe(400);
    expect(await create({ startDate: '2027-01-02', dueDate: '2027-01-01' })).toBe(400);
  });

  it('records completion time, and clears it when reopened', async () => {
    const task = await addTask({ title: 'T' });
    const move = async (status) =>
      (await people.manager.post(`/api/tasks/${task.id}/move`).send({ status })).body.data.task;
    const finished = await move('DONE');
    const first = finished.completedAt;
    expect(finished.completer.name).toBe('manager');
    expect(first).toBeTruthy();
    expect((await move('DONE')).completedAt).toBe(first);
    expect(await move('TODO')).toMatchObject({ completedAt: null, completer: null });
  });
});

describe('board order', () => {
  const move = (task, status, before) =>
    people.manager.post(`/api/tasks/${task.id}/move`).send({ status, beforeId: before?.id });

  it('persists moves within and between columns', async () => {
    const [a, b, c] = [
      await addTask({ title: 'A' }),
      await addTask({ title: 'B' }),
      await addTask({ title: 'C' }),
    ];
    expect(await column('BACKLOG')).toEqual(['A', 'B', 'C']);
    await move(c, 'BACKLOG', a);
    expect(await column('BACKLOG')).toEqual(['C', 'A', 'B']);
    await move(a, 'BACKLOG');
    expect(await column('BACKLOG')).toEqual(['C', 'B', 'A']);
    await move(b, 'DONE');
    await move(a, 'DONE', b);
    expect(await column('BACKLOG')).toEqual(['C']);
    expect(await column('DONE')).toEqual(['A', 'B']);
  });

  it('keeps the order right after many inserts into the same gap', async () => {
    const last = await addTask({ title: 'last' });
    const [x, y] = [await addTask({ title: 'x' }), await addTask({ title: 'y' })];
    await addTask({ title: 'first' }).then((first) => move(first, 'BACKLOG', last));
    for (let round = 0; round < 30; round += 1) {
      const [mover, other] = round % 2 ? [x, y] : [y, x];
      await move(mover, 'BACKLOG', last);
      const titles = await column('BACKLOG');
      expect(titles).toEqual(
        round === 0
          ? ['first', 'y', 'last', 'x']
          : ['first', other === x ? 'x' : 'y', mover === x ? 'x' : 'y', 'last'],
      );
    }
    const positions = (await board()).map((task) => task.position);
    expect(new Set(positions).size).toBe(4);
  });

  it('handles simultaneous moves without duplicate positions', async () => {
    const tasks = [];
    for (let index = 0; index < 6; index += 1) tasks.push(await addTask({ title: `${index}` }));
    const results = await Promise.all(tasks.map((task) => move(task, 'TODO')));
    expect(results.every((result) => result.status === 200)).toBe(true);
    expect(new Set((await board()).map((task) => task.position)).size).toBe(6);
  });

  it('rejects a neighbour that is not in the column', async () => {
    const task = await addTask({ title: 'A' });
    expect((await move(task, 'TODO', { id: randomUUID() })).status).toBe(409);
    expect(await column('BACKLOG')).toEqual(['A']);
  });
});

describe('search, filters and sorting', () => {
  beforeEach(async () => {
    await addTask({
      title: 'Fix login',
      priority: 'URGENT',
      dueDate: '2027-01-05',
      status: 'TODO',
    });
    await addTask({ title: 'Write docs', description: 'login guide', assigneeId: id('member') });
    await addTask({ title: 'Ship', dueDate: '2027-01-01', status: 'DONE' });
  });
  const titles = async (query) =>
    (await people.manager.get(`${url}/tasks?${query}`)).body.data.tasks.map((task) => task.title);

  it('filters project tasks', async () => {
    expect((await titles('q=LOGIN')).sort()).toEqual(['Fix login', 'Write docs']);
    expect(await titles('priority=URGENT')).toEqual(['Fix login']);
    expect(await titles('status=DONE')).toEqual(['Ship']);
    expect(await titles(`assigneeId=${id('member')}`)).toEqual(['Write docs']);
    expect((await titles('assigneeId=unassigned')).sort()).toEqual(['Fix login', 'Ship']);
    expect(await titles('sort=dueDate')).toEqual(['Ship', 'Fix login', 'Write docs']);
    expect(await titles('sort=createdAt&order=desc')).toEqual(['Ship', 'Write docs', 'Fix login']);
    expect((await people.manager.get(`${url}/tasks?sort=passwordHash`)).status).toBe(400);
  });

  it('pages through my own tasks only', async () => {
    const mine = (query) => people.member.get(`/api/tasks?${query}`);
    const before = (await mine('')).body.data.total;
    await addTask({ title: 'Mine done', status: 'DONE', assigneeId: id('member') });
    expect((await mine('')).body.data.total).toBe(before + 1);
    expect((await mine('open=true')).body.data.total).toBeLessThan(before + 1);
    const page = (await mine('pageSize=1&page=2')).body.data;
    expect(page).toMatchObject({ page: 2, pageSize: 1 });
    expect(page.tasks).toHaveLength(1);
    expect((await people.outsider.get('/api/tasks')).body.data.total).toBe(0);
  });
});

describe('subtasks and comments', () => {
  it('manages subtasks for assignees and managers only', async () => {
    const task = await addTask({ title: 'T', assigneeId: id('member') });
    const other = await addTask({ title: 'Other' });
    const base = `/api/tasks/${task.id}/subtasks`;
    const { subtask } = (await people.member.post(base).send({ title: 'Step' })).body.data;
    const checked = await people.member.patch(`${base}/${subtask.id}`).send({ isCompleted: true });
    expect(checked.body.data.subtask.isCompleted).toBe(true);
    const wrongParent = await people.manager.delete(
      `/api/tasks/${other.id}/subtasks/${subtask.id}`,
    );
    expect(wrongParent.status).toBe(404);
    const denied = await people.member.post(`/api/tasks/${other.id}/subtasks`).send({ title: 'x' });
    expect(denied.status).toBe(403);
    expect((await board()).find((item) => item.id === task.id)).toMatchObject({
      subtaskCount: 1,
      subtaskDoneCount: 1,
    });
    expect((await people.member.delete(`${base}/${subtask.id}`)).status).toBe(204);
  });

  it('lets project members comment, with paging and guarded deletion', async () => {
    const task = await addTask({ title: 'T' });
    const base = `/api/tasks/${task.id}/comments`;
    const post = (name, content) => people[name].post(base).send({ content });
    expect((await post('teammate', 'hi')).status).toBe(404);
    expect((await post('member', '  ')).status).toBe(400);
    const { comment } = (await post('member', 'one')).body.data;
    await post('lead', 'two');
    await post('member', 'three');

    const first = (await people.member.get(`${base}?limit=2`)).body.data;
    expect(first.comments.map((item) => item.content)).toEqual(['three', 'two']);
    const rest = (await people.member.get(`${base}?limit=2&cursor=${first.nextCursor}`)).body.data;
    expect(rest.comments.map((item) => item.content)).toEqual(['one']);
    expect(rest.nextCursor).toBeNull();

    const byLead = first.comments[1].id;
    expect((await people.member.delete(`${base}/${byLead}`)).status).toBe(403);
    expect((await people.member.delete(`${base}/${comment.id}`)).status).toBe(204);
    expect((await people.manager.delete(`${base}/${byLead}`)).status).toBe(204);
  });

  it('records activity, which outlives a deleted task', async () => {
    const task = await addTask({ title: 'Gone soon' });
    await people.manager.post(`/api/tasks/${task.id}/move`).send({ status: 'DONE' });
    await people.manager.delete(`/api/tasks/${task.id}`);
    const actions = await prisma.activityLog.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(actions.map((entry) => entry.action)).toEqual([
      'project.created',
      'task.created',
      'task.moved',
      'task.deleted',
    ]);
  });
});
