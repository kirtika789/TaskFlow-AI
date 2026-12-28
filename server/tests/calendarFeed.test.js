import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCalendar } from '../src/lib/ics.js';
import { prisma } from '../src/lib/prisma.js';
import { app, createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
let team;
let project;

const id = (name) => people[name].user.id;
const feed = (token) => request(app).get(`/api/calendar/feed/${token}.ics`);
const createLink = async (name) =>
  (await people[name].post('/api/calendar/feed').expect(201)).body.data.token;
const titles = (text) => [...text.matchAll(/^SUMMARY:(.*)\r$/gm)].map((match) => match[1]);

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'member']) people[name] = await sandbox.signUp(name);
  const create = async (path, input) => (await people.owner.post(path).send(input)).body.data;
  team = (await create('/api/teams', { name: 'Crew' })).team;
  await prisma.teamMember.create({ data: { teamId: team.id, userId: id('member') } });
  project = (
    await create('/api/projects', { teamId: team.id, name: 'Shop', dueDate: '2030-05-31' })
  ).project;
  await prisma.projectMember.create({ data: { projectId: project.id, userId: id('member') } });
  const add = (input) => create(`/api/projects/${project.id}/tasks`, input);
  const assigneeId = id('member');
  await add({ title: 'Print, fold; send', assigneeId, dueDate: '2030-05-01' });
  await add({ title: 'Finished', assigneeId, dueDate: '2030-05-02', status: 'DONE' });
  await add({ title: 'No deadline', assigneeId });
  await add({ title: 'For the owner', assigneeId: id('owner'), dueDate: '2030-05-03' });
});
afterAll(sandbox.cleanup);

describe('calendar link', () => {
  it('lists own unfinished deadlines without signing in', async () => {
    const response = await feed(await createLink('member')).expect(200);
    expect(response.headers['content-type']).toMatch(/^text\/calendar/);
    expect(titles(response.text)).toEqual(['Project due: Shop', 'Print\\, fold\\; send']);
    expect(response.text).toContain('DTSTART;VALUE=DATE:20300501\r\nDTEND;VALUE=DATE:20300502');
  });

  it('is replaced by a new link and can be turned off', async () => {
    const status = async () => (await people.member.get('/api/calendar/feed')).body.data;
    const first = await createLink('member');
    const second = await createLink('member');
    expect(first).not.toBe(second);
    await feed(first).expect(404);
    await feed(second).expect(200);
    expect(await status()).toEqual({ active: true });
    await people.member.delete('/api/calendar/feed').expect(204);
    await feed(second).expect(404);
    expect(await status()).toEqual({ active: false });
    await feed('null').expect(404);
    await request(app).post('/api/calendar/feed').expect(401);
  });

  it('never exposes the stored secret', async () => {
    const token = await createLink('owner');
    const stored = await prisma.user.findUnique({ where: { id: id('owner') } });
    expect(stored.calendarTokenHash).toHaveLength(64);
    expect(stored.calendarTokenHash).not.toContain(token);
    const profile = await people.owner.get('/api/auth/me');
    const members = await people.owner.get(`/api/teams/${team.id}/members`);
    for (const { text } of [profile, members]) expect(text).not.toMatch(/calendarToken/);
  });

  it('stops showing work the person can no longer open', async () => {
    const token = await createLink('member');
    await people.owner.delete(`/api/teams/${team.id}/members/${id('member')}`).expect(204);
    expect(titles((await feed(token).expect(200)).text)).toEqual([]);
  });
});

describe('calendar format', () => {
  const day = new Date('2030-12-31T00:00:00Z');
  const event = (title) => ({ id: 'x', title, description: 'd', url: 'u', day, updatedAt: day });

  it('folds long lines without breaking characters', () => {
    const title = 'दुकान की वेबसाइट 🛒 '.repeat(12).trim();
    const text = buildCalendar('Test', [event(title)]);
    for (const line of text.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(text.replaceAll('\r\n ', '')).toContain(`SUMMARY:${title}\r\n`);
    expect(text).toContain('DTEND;VALUE=DATE:20310101');
  });

  it('keeps text from adding calendar lines', () => {
    const text = buildCalendar('Test', [event('A\r\nEND:VEVENT\nX\\')]);
    expect(text).toContain('SUMMARY:A\\nEND:VEVENT\\nX\\\\\r\n');
    expect(text.match(/^END:VEVENT\r$/gm)).toHaveLength(1);
  });
});
