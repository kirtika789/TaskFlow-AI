import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { localDate } from '../src/lib/dates.js';
import { prisma } from '../src/lib/prisma.js';
import { sendReminders } from '../src/services/reminders.js';
import { createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
let team;
let project;
let url;

const id = (name) => people[name].user.id;
const names = ['owner', 'ann', 'ben', 'outsider'];

beforeAll(async () => {
  await sandbox.setup();
  for (const name of names) people[name] = await sandbox.signUp(name);
  team = (await people.owner.post('/api/teams').send({ name: 'Crew' })).body.data.team;
  await prisma.teamMember.createMany({
    data: ['ann', 'ben'].map((name) => ({ teamId: team.id, userId: id(name) })),
  });
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  await prisma.notification.deleteMany({ where: { userId: { in: names.map(id) } } });
  project = (await people.owner.post('/api/projects').send({ teamId: team.id, name: 'Apollo' }))
    .body.data.project;
  url = `/api/projects/${project.id}`;
  await prisma.projectMember.createMany({
    data: ['ann', 'ben'].map((name) => ({ projectId: project.id, userId: id(name) })),
  });
});

const list = async (name, query = {}) =>
  (await people[name].get('/api/notifications').query(query)).body.data;
/** Everyone's messages, so tests also notice who was told by mistake. */
const inboxes = async () => {
  const result = {};
  for (const name of names) {
    const { notifications } = await list(name);
    if (notifications.length > 0) {
      result[name] = notifications.map(({ type, message }) => `${type}: ${message}`);
    }
  }
  return result;
};
const clear = () => prisma.notification.deleteMany({ where: { userId: { in: names.map(id) } } });
const addTask = async (input = {}) =>
  (await people.owner.post(`${url}/tasks`).send({ title: 'Plan', ...input })).body.data.task;

describe('who is notified', () => {
  it('tells people about tasks assigned to them, once per assignment', async () => {
    const task = await addTask({ assigneeId: id('ann') });
    expect(await inboxes()).toEqual({ ann: ['TASK_ASSIGNED: owner assigned you “Plan”'] });
    await clear();
    const update = (input) => people.owner.patch(`/api/tasks/${task.id}`).send(input).expect(200);
    await update({ assigneeId: id('ann'), title: 'Plan B' });
    expect(await inboxes()).toEqual({});
    await update({ assigneeId: id('ben') });
    await update({ assigneeId: null });
    expect(await inboxes()).toEqual({ ben: ['TASK_ASSIGNED: owner assigned you “Plan B”'] });
  });

  it('never tells people about their own actions', async () => {
    await people.owner.post(`${url}/tasks`).send({ title: 'Mine', assigneeId: id('owner') });
    expect(await inboxes()).toEqual({});
  });

  it('tells the assignee about comments', async () => {
    const task = await addTask({ assigneeId: id('ann') });
    await clear();
    const comment = (name) =>
      people[name].post(`/api/tasks/${task.id}/comments`).send({ content: 'Hello' }).expect(201);
    await comment('ben');
    await comment('ann');
    expect(await inboxes()).toEqual({ ann: ['TASK_COMMENTED: ben commented on “Plan”'] });
  });

  it('tells the creator and assignee when a task is completed, once', async () => {
    const task = await addTask({ assigneeId: id('ann') });
    await clear();
    const move = (name) =>
      people[name].post(`/api/tasks/${task.id}/move`).send({ status: 'DONE' }).expect(200);
    await move('ann');
    await move('ann');
    expect(await inboxes()).toEqual({ owner: ['TASK_COMPLETED: ann completed “Plan”'] });
    await clear();
    await people.owner.patch(`/api/tasks/${task.id}`).send({ status: 'TODO' });
    await people.owner.patch(`/api/tasks/${task.id}`).send({ status: 'DONE' });
    expect(await inboxes()).toEqual({ ann: ['TASK_COMPLETED: owner completed “Plan”'] });
  });

  it('tells members about a new project status or deadline, but not small edits', async () => {
    const update = (input) => people.owner.patch(url).send(input).expect(200);
    await update({ description: 'Words', priority: 'HIGH', status: 'PLANNING' });
    expect(await inboxes()).toEqual({});
    await update({ status: 'ON_HOLD', dueDate: '2030-01-31' });
    const told = [
      'PROJECT_UPDATED: owner changed the status to On Hold and deadline to 31 Jan 2030 in “Apollo”',
    ];
    expect(await inboxes()).toEqual({ ann: told, ben: told });
  });

  it('tells people when they are added, and when their project is deleted', async () => {
    await prisma.projectMember.deleteMany({ where: { projectId: project.id, userId: id('ben') } });
    await people.owner.post(`${url}/members`).send({ userId: id('ben') });
    expect(await inboxes()).toEqual({ ben: ['PROJECT_UPDATED: owner added you to “Apollo”'] });
    await clear();
    await people.owner.delete(url).expect(204);
    const told = ['PROJECT_UPDATED: owner deleted the project “Apollo”'];
    expect(await inboxes()).toEqual({ ann: told, ben: told });
    expect((await list('ann')).notifications[0].project).toBeNull();
  });

  it('does not tell a creator who can no longer open the project', async () => {
    const task = await addTask({ assigneeId: id('ann') });
    await prisma.task.update({ where: { id: task.id }, data: { createdBy: id('outsider') } });
    await clear();
    await people.ann.post(`/api/tasks/${task.id}/move`).send({ status: 'DONE' });
    expect(await inboxes()).toEqual({});
  });

  it('fits long names and titles', async () => {
    await people.owner.patch('/api/auth/me').send({ name: 'n'.repeat(100) });
    await addTask({ title: 't'.repeat(200), assigneeId: id('ann') });
    await people.owner.patch('/api/auth/me').send({ name: 'owner' });
    expect((await list('ann')).total).toBe(1);
  });
});

describe('reading notifications', () => {
  it('pages, filters and counts', async () => {
    for (let i = 1; i <= 3; i++) await addTask({ title: `T${i}`, assigneeId: id('ann') });
    const first = await list('ann', { pageSize: 2 });
    expect(first).toMatchObject({ total: 3, unreadCount: 3, page: 1 });
    expect(first.notifications.map((entry) => entry.message)).toEqual([
      'owner assigned you “T3”',
      'owner assigned you “T2”',
    ]);
    expect(first.notifications[0].project).toEqual({ id: project.id, name: 'Apollo' });
    expect(first.notifications[0]).not.toHaveProperty('dedupeKey');

    const read = await people.ann.patch(`/api/notifications/${first.notifications[0].id}/read`);
    expect(read.body.data).toEqual({ unreadCount: 2 });
    const unread = await list('ann', { unread: true });
    expect(unread.notifications.map((entry) => entry.message)).toEqual([
      'owner assigned you “T2”',
      'owner assigned you “T1”',
    ]);
    expect((await people.ann.patch('/api/notifications/read-all')).body.data.unreadCount).toBe(0);
    expect(await list('ann')).toMatchObject({ total: 3, unreadCount: 0 });
  });

  it("keeps other people's notifications private", async () => {
    await addTask({ assigneeId: id('ann') });
    const [entry] = (await list('ann')).notifications;
    await people.ben.patch(`/api/notifications/${entry.id}/read`).expect(404);
    await people.ben.patch('/api/notifications/read-all').expect(200);
    await people.ann.patch(`/api/notifications/${randomUUID()}/read`).expect(404);
    await people.ann.patch('/api/notifications/nonsense/read').expect(404);
    expect((await list('ann')).unreadCount).toBe(1);
  });
});

describe('deadline reminders', () => {
  const now = new Date('2030-03-10T06:00:00Z');
  const remind = (at = now) => sendReminders({ now: at, where: { projectId: project.id } });

  it('uses the calendar date of the configured time zone', () => {
    const lateEvening = new Date('2030-03-10T20:00:00Z');
    expect(localDate(lateEvening, 'Asia/Kolkata')).toBe('2030-03-11');
    expect(localDate(lateEvening, 'America/New_York')).toBe('2030-03-10');
  });

  it('reminds assignees of unfinished work due by tomorrow', async () => {
    const assigneeId = id('ann');
    await addTask({ title: 'Late', assigneeId, dueDate: '2030-03-09' });
    await addTask({ title: 'Today', assigneeId, dueDate: '2030-03-10' });
    await addTask({ title: 'Tomorrow', assigneeId, dueDate: '2030-03-11' });
    await addTask({ title: 'Later', assigneeId, dueDate: '2030-03-12' });
    await addTask({ title: 'Finished', assigneeId, dueDate: '2030-03-09', status: 'DONE' });
    await addTask({ title: 'Nobody', dueDate: '2030-03-09' });
    await clear();
    expect(await remind()).toBe(3);
    const { ann, ...others } = await inboxes();
    expect(others).toEqual({});
    expect(ann.sort()).toEqual([
      'TASK_DUE_SOON: “Today” is due today',
      'TASK_DUE_SOON: “Tomorrow” is due tomorrow',
      'TASK_OVERDUE: “Late” is overdue. It was due 9 Mar 2030.',
    ]);
  });

  it('never repeats itself, even when several servers run it at once', async () => {
    await addTask({ assigneeId: id('ann'), dueDate: '2030-03-10' });
    await clear();
    const sent = await Promise.all([remind(), remind(), remind()]);
    expect(sent.reduce((sum, count) => sum + count)).toBe(1);
    expect(await remind()).toBe(0);
  });

  it("uses each assignee's own time zone", async () => {
    const zone = (name, timeZone) =>
      people[name].patch('/api/auth/me').send({ timeZone }).expect(200);
    // At 10:30 UTC on the 10th it is already the 11th on Kiritimati, and still the 9th in Niue.
    const at = new Date('2030-03-10T10:30:00Z');
    await addTask({ title: 'Trip', assigneeId: id('ann'), dueDate: '2030-03-12' });
    await zone('ann', 'Pacific/Niue');
    expect(await remind(at)).toBe(0);
    await zone('ann', 'Pacific/Kiritimati');
    expect(await remind(at)).toBe(1);
    await zone('ann', 'Asia/Kolkata');
  });

  it('reminds again when it becomes overdue, moves, or changes hands', async () => {
    const task = await addTask({ assigneeId: id('ann'), dueDate: '2030-03-10' });
    expect(await remind()).toBe(1);
    expect(await remind(new Date('2030-03-11T06:00:00Z'))).toBe(1);
    await people.owner.patch(`/api/tasks/${task.id}`).send({ dueDate: '2030-03-11' });
    expect(await remind()).toBe(1);
    await people.owner.patch(`/api/tasks/${task.id}`).send({ assigneeId: id('ben') });
    expect(await remind()).toBe(1);
  });

  it('leaves completed projects alone', async () => {
    await addTask({ assigneeId: id('ann'), dueDate: '2030-03-10' });
    await people.owner.patch(url).send({ status: 'COMPLETED' });
    expect(await remind()).toBe(0);
  });
});

describe('project activity', () => {
  it('lists who did what, newest first, to people in the project only', async () => {
    const task = await addTask();
    await people.owner.post(`/api/tasks/${task.id}/move`).send({ status: 'DONE' });
    const first = (await people.ann.get(`${url}/activity`).query({ limit: 2 })).body.data;
    expect(first.activity.map((entry) => entry.action)).toEqual(['task.moved', 'task.created']);
    expect(first.activity[0]).toMatchObject({
      user: { name: 'owner' },
      metadata: { title: 'Plan', from: 'BACKLOG', to: 'DONE' },
    });
    const rest = await people.ann.get(`${url}/activity`).query({ cursor: first.nextCursor });
    expect(rest.body.data.activity.map((entry) => entry.action)).toEqual(['project.created']);
    expect(rest.body.data.nextCursor).toBeNull();
    await people.outsider.get(`${url}/activity`).expect(404);
  });
});
