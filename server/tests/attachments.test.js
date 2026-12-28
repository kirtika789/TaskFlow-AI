import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/lib/prisma.js';
import { app, createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
const MB = 1024 * 1024;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
let team;
let project;
let task;

const id = (name) => people[name].user.id;
const base = () => `/api/tasks/${task.id}/attachments`;
const upload = (name, content, agent = people.owner) =>
  agent.post(base()).query({ name }).type('application/octet-stream').send(content);
const read = async () =>
  (await people.owner.get(`/api/tasks/${task.id}`).expect(200)).body.data.task;

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'member', 'viewer', 'outsider']) {
    people[name] = await sandbox.signUp(name);
  }
  team = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data.team;
  await prisma.teamMember.createMany({
    data: ['member', 'viewer'].map((name) => ({ teamId: team.id, userId: id(name) })),
  });
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  project = (await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Apollo' }))
    .body.data.project;
  await prisma.projectMember.createMany({
    data: ['member', 'viewer'].map((name) => ({ projectId: project.id, userId: id(name) })),
  });
  task = (
    await people.owner
      .post(`/api/projects/${project.id}/tasks`)
      .send({ title: 'Poster', assigneeId: id('member') })
  ).body.data.task;
});

describe('adding files', () => {
  it('stores the file, counts it, logs it and returns the same bytes', async () => {
    const { attachment } = (await upload('../पोस्टर (1).png', PNG).expect(201)).body.data;
    expect(attachment).toMatchObject({
      name: 'पोस्टर (1).png',
      mimeType: 'image/png',
      size: PNG.length,
      uploader: { id: id('owner') },
    });
    const details = await read();
    expect(details.attachments).toHaveLength(1);
    expect(details.attachments[0]).not.toHaveProperty('content');
    const list = await people.owner.get(`/api/projects/${project.id}/tasks`);
    expect(list.body.data.tasks[0].attachmentCount).toBe(1);
    const { activity } = (await people.owner.get(`/api/projects/${project.id}/activity`)).body.data;
    expect(activity[0]).toMatchObject({
      action: 'attachment.added',
      metadata: { title: 'Poster', name: 'पोस्टर (1).png' },
    });

    const file = await people.member.get(`${base()}/${attachment.id}`).expect(200);
    expect(Buffer.compare(file.body, PNG)).toBe(0);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(file.headers['content-disposition']).toMatch(/^inline; filename\*=UTF-8''%E0.*%281%29/);
  });

  it('always downloads files that are not images', async () => {
    const { attachment } = (await upload('notes.txt', Buffer.from('<script>')).expect(201)).body
      .data;
    const file = await people.owner.get(`${base()}/${attachment.id}`).expect(200);
    expect(file.headers['content-disposition']).toMatch(/^attachment;/);
    expect(file.headers['content-type']).toBe('text/plain; charset=utf-8');
  });

  it.each([
    ['page.html', Buffer.from('<h1>Hi</h1>')],
    ['logo.svg', Buffer.from('<svg/>')],
    ['fake.png', Buffer.from('not an image')],
    ['binary.txt', Buffer.from([65, 0, 66])],
    ['noextension', PNG],
    ['empty.txt', undefined],
    ['///', PNG],
  ])('refuses %s', async (name, content) => {
    await upload(name, content).expect(400);
    expect((await read()).attachments).toEqual([]);
  });

  it('accepts 2 MB and refuses one byte more', async () => {
    await upload('big.txt', Buffer.alloc(2 * MB, 'a')).expect(201);
    await upload('big.txt', Buffer.alloc(2 * MB + 1, 'a')).expect(413);
    expect((await read()).attachments).toHaveLength(1);
  });

  it('keeps each project under its limit, also when uploads arrive together', async () => {
    await prisma.attachment.create({
      data: {
        taskId: task.id,
        name: 'old.zip',
        mimeType: 'application/zip',
        size: 20 * MB - PNG.length,
      },
    });
    const statuses = (await Promise.all([upload('a.png', PNG), upload('b.png', PNG)])).map(
      (response) => response.status,
    );
    expect(statuses.sort()).toEqual([201, 413]);
  });
});

describe('file permissions', () => {
  it('lets only contributors add, and only people in the project read', async () => {
    const { attachment } = (await upload('a.png', PNG, people.member).expect(201)).body.data;
    await upload('b.png', PNG, people.viewer).expect(403);
    await upload('b.png', PNG, people.outsider).expect(404);
    await people.viewer.get(`${base()}/${attachment.id}`).expect(200);
    await people.outsider.get(`${base()}/${attachment.id}`).expect(404);
    await request(app).get(`${base()}/${attachment.id}`).expect(401);
  });

  it('does not serve a file through another task', async () => {
    const { attachment } = (await upload('a.png', PNG).expect(201)).body.data;
    const other = (
      await people.owner.post(`/api/projects/${project.id}/tasks`).send({ title: 'Other' })
    ).body.data.task;
    await people.owner.get(`/api/tasks/${other.id}/attachments/${attachment.id}`).expect(404);
    await people.owner.delete(`/api/tasks/${other.id}/attachments/${attachment.id}`).expect(404);
  });

  it('lets managers delete any file and others only their own', async () => {
    const own = (await upload('own.png', PNG, people.member)).body.data.attachment;
    const managers = (await upload('managers.png', PNG)).body.data.attachment;
    await people.member.delete(`${base()}/${managers.id}`).expect(403);
    await people.member.delete(`${base()}/${own.id}`).expect(204);
    await people.owner.delete(`${base()}/${managers.id}`).expect(204);
    await people.owner.get(`${base()}/${managers.id}`).expect(404);
    expect((await read()).attachments).toEqual([]);
  });

  it('removes files together with their task', async () => {
    const { attachment } = (await upload('a.png', PNG)).body.data;
    await people.owner.delete(`/api/tasks/${task.id}`).expect(204);
    expect(await prisma.attachmentContent.count({ where: { attachmentId: attachment.id } })).toBe(
      0,
    );
  });
});
