import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { app, createSandbox } from './helpers.js';

const sandbox = createSandbox();
const gemini = vi.fn();
const people = {};
let project;

const task = (id, extra) => ({
  id,
  title: `Task ${id}`,
  description: 'Finished when it works.',
  priority: 'HIGH',
  estimatedHours: 4.2,
  dependsOn: [],
  ...extra,
});
const plan = {
  summary: 'A shop.',
  phases: [
    { name: 'Design', tasks: [task('A'), task('B', { dependsOn: ['A', 'B', 'ghost'] })] },
    { name: 'Build', tasks: [task('C', { dependsOn: ['B'] })] },
  ],
};

/** Response shapes copied from real Gemini answers. */
const answer = (text, status = 'completed') =>
  Response.json({
    status,
    steps: [
      { type: 'thought', signature: 'x' },
      { type: 'model_output', content: [{ type: 'text', text }] },
    ],
  });
const success = (value = plan) => answer(JSON.stringify(value));
const failure = (status, code) => Response.json({ error: { code, message: 'secret' } }, { status });

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'member', 'outsider']) people[name] = await sandbox.signUp(name);
  const { team } = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data;
  await prisma.teamMember.create({ data: { teamId: team.id, userId: people.member.user.id } });
  const created = await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Shop' });
  project = created.body.data.project;
  await prisma.projectMember.create({
    data: { projectId: project.id, userId: people.member.user.id },
  });
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  gemini.mockReset().mockImplementation(async () => success());
  vi.stubGlobal('fetch', gemini);
  await prisma.task.deleteMany({ where: { projectId: project.id } });
});

const generate = (body, agent = people.owner) =>
  agent.post('/api/ai/task-breakdown').send({ prompt: 'An online shopping website', ...body });
const boardTasks = () =>
  prisma.task.findMany({ where: { projectId: project.id }, orderBy: { position: 'asc' } });
const latest = () =>
  prisma.aIHistory.findFirst({
    where: { userId: people.owner.user.id },
    orderBy: { createdAt: 'desc' },
  });

describe('generating a plan', () => {
  it('returns a cleaned plan and adds nothing to the board', async () => {
    const response = await generate({ projectId: project.id });
    expect(response.status).toBe(201);
    const { generation } = response.body.data;
    expect(generation).toMatchObject({ status: 'SUCCESS', model: 'gemini-3.8-flash' });
    const [a, b, c] = generation.plan.phases.flatMap((phase) => phase.tasks);
    expect([a.key, b.key, c.key]).toEqual(['t1', 't2', 't3']);
    expect(a.estimatedHours).toBe(4);
    expect(b.dependsOn).toEqual(['t1']);
    expect(await boardTasks()).toEqual([]);
  });

  it('sends the key in a header and the idea in the body', async () => {
    await generate();
    const [url, options] = gemini.mock.calls[0];
    expect(url).not.toContain('key');
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    expect(JSON.parse(options.body)).toMatchObject({ model: 'gemini-3.8-flash', store: false });
    expect(options.body).toContain('An online shopping website');
  });

  it('validates input and access before calling Google', async () => {
    expect((await generate({ prompt: '   ' })).status).toBe(400);
    expect((await generate({ prompt: 'shop' })).status).toBe(400);
    expect((await generate({ prompt: 'x'.repeat(4001) })).status).toBe(400);
    expect((await generate({ projectId: project.id }, people.member)).status).toBe(403);
    expect((await generate({ projectId: project.id }, people.outsider)).status).toBe(404);
    const anonymous = await request(app).post('/api/ai/task-breakdown').send({ prompt: 'A shop' });
    expect(anonymous.status).toBe(401);
    expect(gemini).not.toHaveBeenCalled();
  });
});

describe('when Gemini misbehaves', () => {
  it.each([
    ['text that is not JSON', () => answer('Sure! Here is your plan')],
    ['an answer cut off by the limit', () => answer('{"summary": "A', 'incomplete')],
    ['the wrong shape', () => success({ phases: 'many' })],
    [
      'an unknown priority',
      () => success({ ...plan, phases: [{ name: 'P', tasks: [task('A', { priority: 'MAX' })] }] }),
    ],
    ['no tasks', () => success({ summary: '', phases: [] })],
    [
      'far too many tasks',
      () =>
        success({
          summary: '',
          phases: [{ name: 'P', tasks: Array.from({ length: 41 }, (_, i) => task(`${i}`)) }],
        }),
    ],
    ['an empty body', () => new Response('')],
  ])('rejects %s', async (_name, reply) => {
    gemini.mockImplementation(async () => reply());
    const response = await generate();
    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('AI_INVALID_RESPONSE');
    expect(await latest()).toMatchObject({ status: 'INVALID_RESPONSE', response: null });
  });

  it.each([
    [429, 'quota_exceeded', 429, 'AI_RATE_LIMITED', 2],
    [503, 'service_unavailable', 503, 'AI_UNAVAILABLE', 2],
    [401, 'authentication', 503, 'AI_KEY_REJECTED', 1],
    [400, 'safety', 422, 'AI_BLOCKED', 1],
    [400, 'invalid_request', 502, 'AI_FAILED', 1],
  ])('reports %i %s honestly', async (status, code, expected, expectedCode, calls) => {
    gemini.mockImplementation(async () => failure(status, code));
    const response = await generate();
    expect(response.status).toBe(expected);
    expect(response.body.error.code).toBe(expectedCode);
    expect(JSON.stringify(response.body)).not.toContain('secret');
    expect(gemini).toHaveBeenCalledTimes(calls);
    expect(await latest()).toMatchObject({ status: 'FAILED', errorCode: expectedCode });
  });

  it('recognises a rejected key in the gateway format', async () => {
    gemini.mockImplementation(async () =>
      Response.json([{ error: { code: 400, details: [{ reason: 'API_KEY_INVALID' }] } }], {
        status: 400,
      }),
    );
    expect((await generate()).body.error.code).toBe('AI_KEY_REJECTED');
  });

  it('reports timeouts and network failures', async () => {
    gemini.mockRejectedValue(new DOMException('late', 'TimeoutError'));
    expect((await generate()).status).toBe(504);
    gemini.mockRejectedValue(new TypeError('fetch failed'));
    expect((await generate()).status).toBe(503);
  });

  it('uses the backup model when the first is overloaded, and says so', async () => {
    gemini.mockImplementationOnce(async () => failure(503, 'service_unavailable'));
    const response = await generate({}, await sandbox.signUp('backup'));
    expect(response.status).toBe(201);
    expect(response.body.data.generation.model).toBe('gemini-3.6-flash');
  });
});

describe('approving suggestions', () => {
  let generation;
  // A separate person, because generating is limited per person per hour.
  beforeAll(async () => {
    people.lead = await sandbox.signUp('lead');
    const teamId = project.team.id;
    const userId = people.lead.user.id;
    await prisma.teamMember.create({ data: { teamId, userId, role: 'MANAGER' } });
  });
  beforeEach(async () => {
    generation = (await generate({}, people.lead)).body.data.generation;
  });
  const approve = (tasks, { agent = people.lead, projectId = project.id } = {}) =>
    agent.post(`/api/ai/history/${generation.id}/tasks`).send({ projectId, tasks });
  const pick = (key, edits) => ({
    key,
    title: `Edited ${key}`,
    description: 'D',
    priority: 'LOW',
    estimatedHours: 2,
    ...edits,
  });

  it('adds only approved tasks, with edits, in plan order', async () => {
    const response = await approve([pick('t3'), pick('t1')]);
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      addedCount: 2,
      generation: { project: { name: 'Shop' } },
    });
    const tasks = await boardTasks();
    expect(tasks.map((item) => item.title)).toEqual(['Edited t1', 'Edited t3']);
    expect(tasks[0]).toMatchObject({
      status: 'BACKLOG',
      priority: 'LOW',
      description: 'D\n\nPhase: Design',
    });
    expect(tasks[1].description).toBe('D\n\nPhase: Build\nDo first: Task B');
  });

  it('links tasks that were approved together', async () => {
    await approve([pick('t1'), pick('t2'), pick('t3')]).expect(201);
    const response = await people.lead.get(`/api/projects/${project.id}/tasks`);
    const { tasks } = response.body.data;
    expect(tasks.map((item) => item.dependsOn.map((other) => other.title))).toEqual([
      [],
      ['Edited t1'],
      ['Edited t2'],
    ]);
    expect(tasks[2].description).toBe('D\n\nPhase: Build');
  });

  it('allows the rest later, but never the same one twice', async () => {
    expect((await approve([pick('t1')])).status).toBe(201);
    expect((await approve([pick('t1'), pick('t2')])).status).toBe(409);
    expect(await boardTasks()).toHaveLength(1);
    expect((await approve([pick('t2')])).status).toBe(201);
    expect(await boardTasks()).toHaveLength(2);
  });

  it('creates no duplicates from simultaneous approvals', async () => {
    const results = await Promise.all([approve([pick('t1')]), approve([pick('t1')])]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await boardTasks()).toHaveLength(1);
  });

  it('adds nothing when any part is invalid', async () => {
    expect((await approve([])).status).toBe(400);
    expect((await approve([pick('t1'), pick('t2', { title: ' ' })])).status).toBe(400);
    expect((await approve([pick('t1'), pick('t1')])).status).toBe(400);
    expect((await approve([pick('t1'), pick('t99')])).status).toBe(404);
    expect(await boardTasks()).toEqual([]);
  });

  it('checks who owns the plan and who manages the project', async () => {
    expect((await approve([pick('t1')], { agent: people.owner })).status).toBe(404);
    expect((await approve([pick('t1')], { agent: people.member })).status).toBe(403);
    expect((await approve([pick('t1')], { agent: people.outsider })).status).toBe(404);
    expect((await approve([pick('t1')], { projectId: randomUUID() })).status).toBe(404);
    expect(await boardTasks()).toEqual([]);
  });

  it('keeps history private and paged', async () => {
    const url = `/api/ai/history/${generation.id}`;
    expect((await people.lead.get(url)).body.data.generation.plan.phases).toHaveLength(2);
    expect((await people.owner.get(url)).status).toBe(404);
    const history = (await people.lead.get('/api/ai/history?pageSize=1')).body.data;
    expect(history.items).toHaveLength(1);
    expect(history.items[0]).toMatchObject({ id: generation.id, taskCount: 3, addedCount: 0 });
    expect(history.total).toBeGreaterThan(1);
    expect((await people.outsider.get('/api/ai/history')).body.data.total).toBe(0);
  });
});

it('limits how many plans one person can generate', async () => {
  const agent = await sandbox.signUp('eager');
  const statuses = [];
  for (let count = 0; count < 21; count += 1) statuses.push((await generate({}, agent)).status);
  expect(statuses.filter((status) => status === 201)).toHaveLength(20);
  expect(statuses.at(-1)).toBe(429);
});
