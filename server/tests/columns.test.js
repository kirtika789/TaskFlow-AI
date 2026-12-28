import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
let team;
let project;

const id = (name) => people[name].user.id;
const standard = [
  { status: 'BACKLOG', name: 'Ideas' },
  { status: 'TODO', name: 'Next' },
  { status: 'IN_PROGRESS', name: 'Design' },
  { status: 'IN_PROGRESS', name: 'Coding' },
  { status: 'IN_REVIEW', name: 'Testing' },
  { status: 'DONE', name: 'Shipped' },
];
const put = (columns, agent = people.owner) =>
  agent.put(`/api/projects/${project.id}/columns`).send({ columns });
const save = async (columns) => (await put(columns).expect(200)).body.data.project.columns;
const addTask = async (input, agent = people.owner) =>
  (await agent.post(`/api/projects/${project.id}/tasks`).send({ title: 'Card', ...input })).body
    .data.task;
const move = (task, input, agent = people.owner) =>
  agent.post(`/api/tasks/${task.id}/move`).send(input);
const read = async (task) =>
  (await people.owner.get(`/api/tasks/${task.id}`).expect(200)).body.data.task;
const named = (columns, name) => columns.find((column) => column.name === name);

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'member', 'outsider']) people[name] = await sandbox.signUp(name);
  team = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data.team;
  await prisma.teamMember.create({ data: { teamId: team.id, userId: id('member') } });
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  project = (await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Shop' })).body
    .data.project;
  await prisma.projectMember.create({ data: { projectId: project.id, userId: id('member') } });
});

describe('editing columns', () => {
  it('gives existing tasks a place without marking them as edited', async () => {
    expect(project.columns).toEqual([]);
    const task = await addTask({ status: 'IN_PROGRESS' });
    expect(task.column).toBeNull();
    const columns = await save(standard);
    expect(columns.map(({ status, name }) => ({ status, name }))).toEqual(standard);
    const placed = await read(task);
    expect(placed.column.name).toBe('Design');
    expect(placed.updatedAt).toBe(task.updatedAt);
  });

  it('renames, reorders and removes, keeping tasks and their status', async () => {
    const columns = await save(standard);
    const coding = named(columns, 'Coding');
    const design = named(columns, 'Design');
    const task = await addTask({ status: 'IN_PROGRESS', columnId: design.id });
    const rest = columns.filter((column) => column.status !== 'IN_PROGRESS');

    const swapped = await save([...rest, { ...coding, name: 'Build' }, design]);
    expect(swapped.map((column) => column.name)).toEqual([
      'Ideas',
      'Next',
      'Build',
      'Design',
      'Testing',
      'Shipped',
    ]);
    expect((await read(task)).column.name).toBe('Design');

    await save([...rest, coding]);
    expect(await read(task)).toMatchObject({
      status: 'IN_PROGRESS',
      column: { name: 'Coding' },
    });
    expect(await save([])).toEqual([]);
    expect(await read(task)).toMatchObject({ status: 'IN_PROGRESS', column: null });
  });

  it.each([
    ['a status without a column', standard.slice(1)],
    ['equal names', [...standard, { status: 'DONE', name: 'IDEAS' }]],
    ['an empty name', [...standard, { status: 'DONE', name: ' ' }]],
    [
      'too many columns',
      [...standard, ...Array.from({ length: 7 }, (_, i) => ({ status: 'DONE', name: `X${i}` }))],
    ],
  ])('refuses %s', async (_name, columns) => {
    await put(columns).expect(400);
  });

  it('refuses unknown columns and moving a column to another status', async () => {
    const columns = await save(standard);
    const [first, ...rest] = columns;
    await put([{ ...first, id: id('owner') }, ...rest]).expect(409);
    await put([...columns.slice(0, 5), { ...columns[5], status: 'TODO' }, standard[5]]).expect(400);
    expect(
      (await people.owner.get(`/api/projects/${project.id}`)).body.data.project.columns,
    ).toEqual(columns);
  });

  it('is only for project managers', async () => {
    await put(standard, people.member).expect(403);
    await put(standard, people.outsider).expect(404);
  });
});

describe('tasks in own columns', () => {
  let columns;
  beforeEach(async () => {
    columns = await save(standard);
  });

  it('moves between two columns of one status', async () => {
    const task = await addTask({ status: 'IN_PROGRESS', assigneeId: id('member') });
    const coding = named(columns, 'Coding');
    const input = { status: 'IN_PROGRESS', columnId: coding.id };
    const moved = (await move(task, input, people.member).expect(200)).body.data.task;
    expect(moved.column).toEqual({ id: coding.id, name: 'Coding' });
    const { activity } = (await people.owner.get(`/api/projects/${project.id}/activity`)).body.data;
    expect(activity[0]).toMatchObject({
      action: 'task.moved',
      metadata: { fromName: 'Design', toName: 'Coding' },
    });
    // Reordering without naming a column keeps it.
    await move(task, { status: 'IN_PROGRESS' }).expect(200);
    expect((await read(task)).column.name).toBe('Coding');
  });

  it('uses the first column when only a status is given', async () => {
    const task = await addTask({ status: 'IN_PROGRESS' });
    await move(task, { status: 'DONE' }).expect(200);
    expect((await read(task)).column.name).toBe('Shipped');
    await people.owner.patch(`/api/tasks/${task.id}`).send({ status: 'IN_PROGRESS' }).expect(200);
    expect(await read(task)).toMatchObject({ column: { name: 'Design' }, completedAt: null });
    await people.owner.patch(`/api/tasks/${task.id}`).send({ title: 'Renamed' }).expect(200);
    expect((await read(task)).column.name).toBe('Design');
  });

  it('keeps who finished a task when it moves between two finished columns', async () => {
    const more = await save([...columns, { status: 'DONE', name: 'Archived' }]);
    const task = await addTask({ status: 'TODO', assigneeId: id('member') });
    await move(task, { status: 'DONE' }, people.member).expect(200);
    const before = await read(task);
    const count = () =>
      prisma.notification.count({
        where: { relatedTaskId: task.id, type: 'TASK_COMPLETED' },
      });
    const notified = await count();
    await move(task, { status: 'DONE', columnId: named(more, 'Archived').id }).expect(200);
    const after = await read(task);
    expect(after.column.name).toBe('Archived');
    expect(after.completedAt).toBe(before.completedAt);
    expect(after.completer.id).toBe(id('member'));
    expect(await count()).toBe(notified);
  });

  it('refuses a column of another status or project', async () => {
    const task = await addTask({ status: 'TODO' });
    const coding = named(columns, 'Coding').id;
    await move(task, { status: 'TODO', columnId: coding }).expect(400);
    const other = (
      await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Other' })
    ).body.data.project;
    await people.owner
      .post(`/api/projects/${other.id}/tasks`)
      .send({ title: 'X', status: 'IN_PROGRESS', columnId: coding })
      .expect(409);
  });

  it('still holds back waiting tasks', async () => {
    const first = await addTask({ status: 'TODO' });
    const second = await addTask({ status: 'TODO' });
    await people.owner.post(`/api/tasks/${second.id}/dependencies`).send({ dependsOnId: first.id });
    const columnId = named(columns, 'Coding').id;
    await move(second, { status: 'IN_PROGRESS', columnId }).expect(409);
  });
});
