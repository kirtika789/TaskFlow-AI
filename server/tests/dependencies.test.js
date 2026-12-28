import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { reaches } from '../src/services/dependencies.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
let team;
let project;
let a;
let b;
let c;

const id = (name) => people[name].user.id;
const addTask = async (title, input = {}, projectId = project.id) =>
  (await people.owner.post(`/api/projects/${projectId}/tasks`).send({ title, ...input })).body.data
    .task;
const link = (task, other, agent = people.owner) =>
  agent.post(`/api/tasks/${task.id}/dependencies`).send({ dependsOnId: other.id });
const move = (task, status, agent = people.owner) =>
  agent.post(`/api/tasks/${task.id}/move`).send({ status });
const read = async (task) =>
  (await people.owner.get(`/api/tasks/${task.id}`).expect(200)).body.data.task;

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'member', 'outsider']) people[name] = await sandbox.signUp(name);
  team = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data.team;
  await prisma.teamMember.create({ data: { teamId: team.id, userId: id('member') } });
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  project = (await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Apollo' }))
    .body.data.project;
  a = await addTask('A');
  b = await addTask('B', { assigneeId: id('member') });
  c = await addTask('C');
});

describe('linking tasks', () => {
  it('shows the link from both sides, in lists and in the activity log', async () => {
    const response = await link(b, a).expect(201);
    const linkedA = { id: a.id, title: 'A', status: 'BACKLOG' };
    expect(response.body.data.task.dependsOn).toEqual([linkedA]);
    expect((await read(a)).neededBy).toEqual([{ id: b.id, title: 'B', status: 'BACKLOG' }]);
    const list = await people.owner.get(`/api/projects/${project.id}/tasks`);
    expect(list.body.data.tasks.find((task) => task.id === b.id).dependsOn).toEqual([linkedA]);

    await link(b, a).expect(201); // Again: nothing changes.
    await people.owner.delete(`/api/tasks/${b.id}/dependencies/${a.id}`).expect(204);
    await people.owner.delete(`/api/tasks/${b.id}/dependencies/${a.id}`).expect(404);
    expect((await read(b)).dependsOn).toEqual([]);
    const { activity } = (await people.owner.get(`/api/projects/${project.id}/activity`)).body.data;
    expect(activity.slice(0, 2).map(({ action, metadata }) => [action, metadata])).toEqual([
      ['dependency.removed', { title: 'B', dependsOn: 'A' }],
      ['dependency.added', { title: 'B', dependsOn: 'A' }],
    ]);
  });

  it('refuses circles, itself, and tasks from elsewhere', async () => {
    await link(b, a).expect(201);
    await link(c, b).expect(201);
    expect((await link(a, c)).status).toBe(409);
    expect((await link(a, a)).status).toBe(400);
    const other = (
      await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Other' })
    ).body.data.project;
    expect((await link(a, await addTask('Elsewhere', {}, other.id))).status).toBe(400);
    expect((await link(a, { id: 'nonsense' })).status).toBe(400);
  });

  it('never lets simultaneous requests form a circle', async () => {
    const statuses = (await Promise.all([link(a, b), link(b, a)])).map(({ status }) => status);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  it('is only for people who manage the project', async () => {
    await link(b, a).expect(201);
    expect((await link(b, c, people.member)).status).toBe(403);
    expect((await link(b, c, people.outsider)).status).toBe(404);
    const remove = (agent) => agent.delete(`/api/tasks/${b.id}/dependencies/${a.id}`);
    expect((await remove(people.member)).status).toBe(403);
    expect((await remove(people.outsider)).status).toBe(404);
  });

  it('goes away with either task', async () => {
    await link(b, a).expect(201);
    await link(c, b).expect(201);
    await people.owner.delete(`/api/tasks/${b.id}`).expect(204);
    expect((await read(c)).dependsOn).toEqual([]);
    expect((await read(a)).neededBy).toEqual([]);
  });
});

describe('waiting tasks', () => {
  beforeEach(() => link(b, a).expect(201));

  it('cannot start or finish until the other task is done', async () => {
    for (const status of ['IN_PROGRESS', 'IN_REVIEW', 'DONE']) {
      const response = await move(b, status, people.member);
      expect(response.status).toBe(409);
      expect(response.body.error.message).toContain('“A”');
      await people.member.patch(`/api/tasks/${b.id}`).send({ status }).expect(409);
    }
    await move(b, 'TODO', people.member).expect(200);
    await people.member.patch(`/api/tasks/${b.id}`).send({ description: 'Notes' }).expect(200);
    await move(a, 'DONE').expect(200);
    await move(b, 'IN_PROGRESS', people.member).expect(200);
  });

  it('may keep moving if they had already started, but not finish', async () => {
    await move(c, 'IN_PROGRESS').expect(200);
    await link(c, a).expect(201);
    await move(c, 'IN_REVIEW').expect(200);
    expect((await move(c, 'DONE')).status).toBe(409);
    await move(c, 'BACKLOG').expect(200);
    expect((await move(c, 'IN_PROGRESS')).status).toBe(409);
  });

  it('can be reordered when done, even if the other task is reopened', async () => {
    await move(a, 'DONE').expect(200);
    await move(b, 'DONE').expect(200);
    await move(a, 'TODO').expect(200);
    await move(b, 'DONE').expect(200);
  });
});

it('finds indirect links and survives circles', () => {
  const edges = new Map([
    ['a', ['b']],
    ['b', ['c', 'a']],
  ]);
  expect(reaches(edges, 'a', 'c')).toBe(true);
  expect(reaches(edges, 'c', 'a')).toBe(false);
  expect(reaches(edges, 'a', 'z')).toBe(false);
});
