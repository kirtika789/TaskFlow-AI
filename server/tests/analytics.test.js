import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fromDate, localDate, toDate } from '../src/lib/dates.js';
import { prisma } from '../src/lib/prisma.js';
import { recentWeeks } from '../src/services/analytics.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
let team;
let otherTeam;
const projects = {};

const id = (name) => people[name].user.id;
const today = localDate(new Date());
const dayFrom = (offset) => fromDate(new Date(toDate(today).getTime() + offset * 86_400_000));

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'member', 'outsider']) people[name] = await sandbox.signUp(name);
  const create = async (path, input) => (await people.owner.post(path).send(input)).body.data;
  team = (await create('/api/teams', { name: 'Crew' })).team;
  otherTeam = (await create('/api/teams', { name: 'Other' })).team;
  await prisma.teamMember.create({ data: { teamId: team.id, userId: id('member') } });
  for (const [name, teamId, status] of [
    ['Apollo', team.id, 'ACTIVE'],
    ['Borealis', team.id, 'PLANNING'],
    ['Comet', otherTeam.id, 'ACTIVE'],
  ]) {
    const input = { teamId, name, status, dueDate: dayFrom(1) };
    projects[name] = (await create('/api/projects', input)).project;
  }
  await prisma.projectMember.create({
    data: { projectId: projects.Apollo.id, userId: id('member') },
  });
  const add = (project, input) => create(`/api/projects/${projects[project].id}/tasks`, input);
  const assigneeId = id('member');
  await add('Apollo', { title: 'Launch rocket', assigneeId, status: 'DONE', priority: 'HIGH' });
  await add('Apollo', { title: 'Late paint', assigneeId, status: 'TODO', dueDate: dayFrom(-1) });
  await add('Apollo', { title: 'Due today', status: 'IN_PROGRESS', dueDate: today });
  await add('Apollo', { title: 'Late but done', status: 'DONE', dueDate: dayFrom(-1) });
  const finish = (await people.owner.get(`/api/projects/${projects.Apollo.id}/tasks`)).body.data;
  const launch = finish.tasks.find((task) => task.title === 'Launch rocket');
  // Finished by the assignee, unlike "Late but done", which the owner finished.
  await people.owner.post(`/api/tasks/${launch.id}/move`).send({ status: 'TODO' }).expect(200);
  await people.member.post(`/api/tasks/${launch.id}/move`).send({ status: 'DONE' }).expect(200);
  await add('Borealis', { title: 'Hidden rocket', priority: 'URGENT', dueDate: today });
  await add('Comet', { title: 'Comet task' });
});
afterAll(sandbox.cleanup);

const overview = async (name, query = {}) =>
  (await people[name].get('/api/analytics/overview').query(query)).body.data.analytics;

describe('analytics', () => {
  it('adds up every project a person can open', async () => {
    const result = await overview('owner');
    expect(result.totals).toEqual({
      projects: 3,
      activeProjects: 2,
      tasks: 6,
      completed: 2,
      pending: 4,
      overdue: 1,
      completionRate: 33,
    });
    expect(result.byStatus).toEqual({
      BACKLOG: 2,
      TODO: 1,
      IN_PROGRESS: 1,
      IN_REVIEW: 0,
      DONE: 2,
    });
    expect(result.byPriority).toEqual({ LOW: 0, MEDIUM: 4, HIGH: 1, URGENT: 1 });
    expect(result.members).toEqual([
      { user: expect.objectContaining({ name: 'member' }), completed: 1, open: 1, overdue: 1 },
      { user: expect.objectContaining({ name: 'owner' }), completed: 1, open: 0, overdue: 0 },
    ]);
    expect(result.unassigned).toEqual({ completed: 0, open: 3, overdue: 0 });
    expect(result.weeks).toHaveLength(8);
    expect(result.weeks.at(-1)).toMatchObject({ created: 6, completed: 2 });
  });

  it('counts only what each person may see, even from a warm cache', async () => {
    const result = await overview('member');
    expect(result.projects.map((project) => project.name)).toEqual(['Apollo']);
    expect(result.totals).toMatchObject({ projects: 1, tasks: 4, overdue: 1, completionRate: 50 });
    expect((await overview('outsider')).totals).toMatchObject({ projects: 0, tasks: 0 });
  });

  it('narrows to a team or project without widening access', async () => {
    expect((await overview('owner', { teamId: otherTeam.id })).totals.tasks).toBe(1);
    expect((await overview('outsider', { teamId: team.id })).totals.projects).toBe(0);
    await people.owner.get('/api/analytics/overview').query({ teamId: 'nope' }).expect(400);
    const url = (name) => `/api/analytics/projects/${projects[name].id}`;
    const one = (await people.member.get(url('Apollo')).expect(200)).body.data.analytics;
    expect(one.totals).toMatchObject({ projects: 1, tasks: 4 });
    await people.member.get(url('Borealis')).expect(404);
    await people.outsider.get(url('Apollo')).expect(404);
  });

  it('updates as soon as a task changes', async () => {
    const before = (await overview('owner', { teamId: otherTeam.id })).totals.completed;
    const url = `/api/projects/${projects.Comet.id}/tasks`;
    const task = (await people.owner.get(url)).body.data.tasks[0];
    await people.owner.post(`/api/tasks/${task.id}/move`).send({ status: 'DONE' }).expect(200);
    const after = await overview('owner', { teamId: otherTeam.id });
    expect([before, after.totals.completed]).toEqual([0, 1]);
  });

  it('puts events in the week they happened locally, starting on Monday', async () => {
    expect(recentWeeks('2027-01-03').slice(-2)).toEqual(['2026-12-21', '2026-12-28']);
    expect(recentWeeks('2027-01-04').at(-1)).toBe('2027-01-04');
    const project = (
      await people.owner.post('/api/projects').send({ teamId: otherTeam.id, name: 'Weeks' })
    ).body.data.project;
    const weeks = recentWeeks(today);
    // 19:00 UTC on Sunday is already Monday in the default zone, Asia/Kolkata.
    const sundayEvening = new Date(toDate(weeks[5]).getTime() - 5 * 3_600_000);
    await prisma.task.create({
      data: { projectId: project.id, title: 'x', position: 1, createdAt: sundayEvening },
    });
    const url = `/api/analytics/projects/${project.id}`;
    const result = (await people.owner.get(url)).body.data.analytics.weeks;
    expect(result.map((week) => week.created)).toEqual([0, 0, 0, 0, 0, 1, 0, 0]);
    await people.owner.delete(`/api/projects/${project.id}`).expect(204);
  });
});

describe('calendar', () => {
  const calendar = (name, query) => people[name].get('/api/calendar').query(query);

  it('lists work due in the range that the person can open', async () => {
    const range = { from: today, to: dayFrom(1) };
    const all = (await calendar('owner', range)).body.data;
    expect(all.tasks.map((task) => task.title).sort()).toEqual(['Due today', 'Hidden rocket']);
    expect(all.tasks[0].dueDate).toBe(today);
    expect(all.projects).toHaveLength(3);
    const own = (await calendar('member', range)).body.data;
    expect(own.tasks.map((task) => task.title)).toEqual(['Due today']);
    expect(own.projects.map((project) => project.name)).toEqual(['Apollo']);
    const mine = (await calendar('member', { from: dayFrom(-1), to: today, mine: true })).body.data;
    expect(mine.tasks.map((task) => task.title)).toEqual(['Late paint']);
  });

  it('refuses missing, reversed and very long ranges', async () => {
    await calendar('owner', {}).expect(400);
    await calendar('owner', { from: '2027-02-30', to: '2027-03-01' }).expect(400);
    await calendar('owner', { from: '2027-02-02', to: '2027-02-01' }).expect(400);
    await calendar('owner', { from: '2027-01-01', to: '2027-12-31' }).expect(400);
  });
});

describe('search', () => {
  const search = async (name, q) => {
    const { projects: found, tasks } = (await people[name].get('/api/search').query({ q })).body
      .data;
    return [found.map((project) => project.name), tasks.map((task) => task.title)];
  };

  it('finds projects and tasks, unfinished first, and only visible ones', async () => {
    expect(await search('owner', 'ROCKET')).toEqual([[], ['Hidden rocket', 'Launch rocket']]);
    expect(await search('member', 'rocket')).toEqual([[], ['Launch rocket']]);
    expect(await search('owner', 'apol')).toEqual([['Apollo'], []]);
    expect(await search('outsider', 'o')).toEqual([[], []]);
    await people.owner.get('/api/search').query({ q: '  ' }).expect(400);
  });
});
