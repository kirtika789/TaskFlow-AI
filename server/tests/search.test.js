import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fromDate, localDate, toDate } from '../src/lib/dates.js';
import { prisma } from '../src/lib/prisma.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
const projects = {};
let team;
let otherTeam;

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
  for (const [name, teamId] of [
    ['Apollo', team.id],
    ['Borealis', team.id],
    ['Comet', otherTeam.id],
  ]) {
    projects[name] = (await create('/api/projects', { teamId, name })).project;
  }
  await prisma.projectMember.create({
    data: { projectId: projects.Apollo.id, userId: id('member') },
  });
  const add = async (project, input) =>
    (await create(`/api/projects/${projects[project].id}/tasks`, input)).task;
  const assigneeId = id('member');
  await add('Apollo', { title: 'Late', assigneeId, dueDate: dayFrom(-1), estimatedHours: 5 });
  const soon = { title: 'Soon', assigneeId, dueDate: dayFrom(6), estimatedHours: 2.5 };
  const { id: soonId } = await add('Apollo', soon);
  await add('Apollo', { title: 'Next week', assigneeId, dueDate: dayFrom(7), estimatedHours: 9 });
  await add('Apollo', { title: 'Finished', assigneeId, status: 'DONE', dueDate: dayFrom(-1) });
  await add('Apollo', { title: 'Nobody', priority: 'HIGH' });
  await add('Borealis', { title: 'Hidden', assigneeId: id('owner'), estimatedHours: 50 });
  await add('Comet', { title: 'Elsewhere' });
  await people.owner.post(`/api/tasks/${soonId}/comments`).send({ content: 'Ask the Printer' });
  await prisma.attachment.create({
    data: { taskId: soonId, name: 'invoice-77.pdf', mimeType: 'application/pdf', size: 1 },
  });
});
afterAll(sandbox.cleanup);

const search = async (name, query) =>
  (await people[name].get('/api/search/tasks').query(query).expect(200)).body.data.tasks.map(
    (task) => task.title,
  );

describe('searching tasks', () => {
  it('covers only projects the person can open', async () => {
    expect(await search('owner', {})).toHaveLength(7);
    expect(await search('member', {})).toHaveLength(5);
    expect(await search('outsider', {})).toEqual([]);
    expect(await search('member', { projectId: projects.Borealis.id })).toEqual([]);
    expect(await search('member', { teamId: otherTeam.id })).toEqual([]);
  });

  it('looks in comments and file names too', async () => {
    expect(await search('owner', { q: 'printer' })).toEqual(['Soon']);
    expect(await search('owner', { q: 'INVOICE-77' })).toEqual(['Soon']);
    expect(await search('outsider', { q: 'printer' })).toEqual([]);
  });

  it('combines filters', async () => {
    expect(await search('owner', { dueTo: dayFrom(-1), open: true })).toEqual(['Late']);
    expect(await search('owner', { dueFrom: today, dueTo: dayFrom(6) })).toEqual(['Soon']);
    expect(await search('owner', { noDueDate: true, teamId: team.id, sort: 'createdAt' })).toEqual([
      'Nobody',
      'Hidden',
    ]);
    expect(await search('owner', { assigneeId: 'unassigned', priority: 'HIGH' })).toEqual([
      'Nobody',
    ]);
    expect(await search('owner', { assigneeId: id('owner'), open: true })).toEqual(['Hidden']);
  });

  it('pages through results and refuses invalid filters', async () => {
    const get = (query) => people.owner.get('/api/search/tasks').query(query);
    const page = (await get({ page: 2, pageSize: 5 })).body.data;
    expect([page.total, page.tasks.length]).toEqual([7, 2]);
    await get({ teamId: 'x' }).expect(400);
    await get({ dueTo: '2030-02-31' }).expect(400);
  });

  it('offers only own teams, visible projects and team mates', async () => {
    const options = async (name) =>
      (await people[name].get('/api/search/options').expect(200)).body.data;
    const names = (list) => list.map((item) => item.name);
    const member = await options('member');
    expect(names(member.teams)).toEqual(['Crew']);
    expect(names(member.projects)).toEqual(['Apollo']);
    expect(names(member.people)).toEqual(['member', 'owner']);
    // The owner is also in another team, which the member must not learn about.
    expect(member.people[1].teamIds).toEqual([team.id]);
    expect(JSON.stringify(member)).not.toContain('@');
    expect(await options('outsider')).toMatchObject({ teams: [], projects: [], people: [] });
  });
});

describe('team workload', () => {
  const workload = (name) => people[name].get(`/api/teams/${team.id}/workload`);

  it('adds up unfinished work per person', async () => {
    const { members, unassigned } = (await workload('owner').expect(200)).body.data.workload;
    expect(members.map(({ user, ...counts }) => [user.name, counts])).toEqual([
      ['member', { open: 3, overdue: 1, dueSoon: 1, hours: 16.5, hoursSoon: 7.5, unestimated: 0 }],
      ['owner', { open: 1, overdue: 0, dueSoon: 0, hours: 50, hoursSoon: 0, unestimated: 0 }],
    ]);
    expect(unassigned).toMatchObject({ open: 1, unestimated: 1 });
  });

  it('leaves out projects the viewer cannot open, and outsiders', async () => {
    const { members } = (await workload('member').expect(200)).body.data.workload;
    expect(members.find(({ user }) => user.name === 'owner')).toMatchObject({ open: 0, hours: 0 });
    await workload('outsider').expect(404);
  });
});
