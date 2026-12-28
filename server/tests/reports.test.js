import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromDate, localDate, toDate } from '../src/lib/dates.js';
import { prisma } from '../src/lib/prisma.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
const gemini = vi.fn();
const people = {};
let team;
let project;

const id = (name) => people[name].user.id;
const today = localDate(new Date());
const dayFrom = (offset) => fromDate(new Date(toDate(today).getTime() + offset * 86_400_000));
const content = {
  summary: 'A steady week.',
  highlights: ['Logo finished'],
  risks: [],
  suggestions: ['Fix the payment page', ' '],
};
const answer = (value) =>
  Response.json({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(value) }] }],
  });
const url = (projectId = project.id) => `/api/projects/${projectId}/reports`;
const list = async (name) => (await people[name].get(url()).expect(200)).body.data.reports;

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'member', 'outsider']) people[name] = await sandbox.signUp(name);
  team = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data.team;
  await prisma.teamMember.create({ data: { teamId: team.id, userId: id('member') } });
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  gemini.mockReset().mockImplementation(async () => answer(content));
  vi.stubGlobal('fetch', gemini);
  project = (await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Shop' })).body
    .data.project;
  await prisma.projectMember.create({ data: { projectId: project.id, userId: id('member') } });
  const add = async (input) =>
    (await people.owner.post(`/api/projects/${project.id}/tasks`).send(input)).body.data.task;
  await add({ title: 'Logo', status: 'DONE', assigneeId: id('member') });
  const old = await add({ title: 'Old work', status: 'DONE' });
  const longAgo = new Date(Date.now() - 10 * 86_400_000);
  await prisma.task.update({
    where: { id: old.id },
    data: { createdAt: longAgo, completedAt: longAgo },
  });
  const late = await add({ title: 'Payment page', dueDate: dayFrom(-1), priority: 'URGENT' });
  const next = await add({ title: 'Launch', dueDate: dayFrom(6) });
  await add({ title: 'Later', dueDate: dayFrom(7), status: 'IN_PROGRESS' });
  await people.owner.post(`/api/tasks/${next.id}/dependencies`).send({ dependsOnId: late.id });
});

describe('weekly reports', () => {
  it('counts the week itself, saves the text and shares it with the project', async () => {
    const { report } = (await people.owner.post(url()).expect(201)).body.data;
    expect(report.stats).toEqual({
      from: dayFrom(-7),
      to: today,
      total: 5,
      done: 2,
      progress: 40,
      created: 4,
      completedBefore: 1,
      completed: 1,
      overdue: 1,
      dueSoon: 1,
      inProgress: 1,
      waiting: 1,
    });
    expect(report.content).toEqual({ ...content, suggestions: ['Fix the payment page'] });
    expect(await list('member')).toEqual([report]);
    const { activity } = (await people.owner.get(`/api/projects/${project.id}/activity`)).body.data;
    expect(activity[0].action).toBe('report.created');
  });

  it('sends task titles but no names or email addresses to the AI', async () => {
    await people.owner.post(url()).expect(201);
    const { input } = JSON.parse(gemini.mock.calls[0][1].body);
    expect(input).toContain('Payment page (urgent priority');
    expect(input).not.toMatch(/@|member|owner/);
  });

  it('saves nothing when the AI fails or answers badly', async () => {
    gemini.mockImplementation(async () => answer({ summary: ' ' }));
    await people.owner.post(url()).expect(502);
    gemini.mockImplementation(async () => Response.json({ error: {} }, { status: 429 }));
    await people.owner.post(url()).expect(429);
    expect(await list('owner')).toEqual([]);
  });

  it('does not ask the AI about an empty project', async () => {
    const empty = (
      await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Empty' })
    ).body.data.project;
    await people.owner.post(url(empty.id)).expect(409);
    expect(gemini).not.toHaveBeenCalled();
  });

  it('lets only managers create and delete, and hides reports from outsiders', async () => {
    await people.member.post(url()).expect(403);
    const { report } = (await people.owner.post(url()).expect(201)).body.data;
    await people.outsider.get(url()).expect(404);
    await people.member.delete(`${url()}/${report.id}`).expect(403);
    await people.owner.delete(`${url()}/${report.id}`).expect(204);
    await people.owner.delete(`${url()}/${report.id}`).expect(404);
    expect(await list('member')).toEqual([]);
  });
});
