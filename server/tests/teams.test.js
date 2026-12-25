import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { app, createSandbox } from './helpers.js';

const sandbox = createSandbox();
const people = {};
let team;
let url;

beforeAll(async () => {
  await sandbox.setup();
  for (const name of ['owner', 'admin', 'admin2', 'manager', 'member', 'outsider']) {
    people[name] = await sandbox.signUp(name);
  }
});
afterAll(sandbox.cleanup);

beforeEach(async () => {
  const response = await people.owner.post('/api/teams').send({ name: 'Rocket' });
  team = response.body.data.team;
  url = `/api/teams/${team.id}`;
  await prisma.teamMember.createMany({
    data: [
      ['admin', 'ADMIN'],
      ['admin2', 'ADMIN'],
      ['manager', 'MANAGER'],
      ['member', 'MEMBER'],
    ].map(([name, role]) => ({ teamId: team.id, userId: people[name].user.id, role })),
  });
});

const id = (name) => people[name].user.id;
const roleOf = async (name) =>
  (
    await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: team.id, userId: id(name) } },
    })
  )?.role;

async function expectStatuses(expected, send) {
  const actual = {};
  for (const name of Object.keys(expected)) actual[name] = (await send(people[name], name)).status;
  expect(actual).toEqual(expected);
}

describe('team access', () => {
  it('creates a team owned by its creator', () => {
    expect(team).toMatchObject({ role: 'OWNER', ownerId: id('owner'), memberCount: 1 });
  });

  it('requires a session', async () => {
    expect((await request(app).get('/api/teams')).status).toBe(401);
    expect((await request(app).get(url)).status).toBe(401);
  });

  it('hides teams from outsiders on every route', async () => {
    const { outsider } = people;
    const responses = await Promise.all([
      outsider.get(url),
      outsider.patch(url).send({ name: 'x' }),
      outsider.delete(url),
      outsider.get(`${url}/members`),
      outsider.patch(`${url}/members/${id('member')}`).send({ role: 'ADMIN' }),
      outsider.delete(`${url}/members/${id('member')}`),
      outsider.get(`${url}/invitations`),
      outsider.post(`${url}/invitations`).send({ email: 'a@example.test', role: 'MEMBER' }),
      outsider.post(`${url}/transfer`).send({ userId: id('outsider') }),
      outsider.get('/api/teams/not-a-uuid'),
      outsider.get(`/api/teams/${randomUUID()}`),
    ]);
    expect(new Set(responses.map((response) => response.status))).toEqual(new Set([404]));
    expect((await outsider.get('/api/teams')).body.data.teams).toEqual([]);
  });

  it('lets every member view the team and its people', async () => {
    const all = { owner: 200, admin: 200, manager: 200, member: 200 };
    await expectStatuses(all, (agent) => agent.get(url));
    await expectStatuses(all, (agent) => agent.get(`${url}/members`));
    const { members } = (await people.member.get(`${url}/members`)).body.data;
    expect(members[0].role).toBe('OWNER');
    expect(JSON.stringify(members)).not.toContain('passwordHash');
  });
});

describe('team settings', () => {
  it('only lets the owner change or delete the team', async () => {
    const denied = { member: 403, manager: 403, admin: 403 };
    await expectStatuses({ ...denied, owner: 200 }, (agent) =>
      agent.patch(url).send({ name: 'Renamed', description: '' }),
    );
    await expectStatuses({ ...denied, owner: 204 }, (agent) => agent.delete(url));
    expect((await people.owner.get(url)).status).toBe(404);
  });

  it('validates the name', async () => {
    expect((await people.owner.patch(url).send({ name: ' ' })).status).toBe(400);
  });
});

describe('roles', () => {
  const setRole = (actor, target, role) =>
    people[actor].patch(`${url}/members/${id(target)}`).send({ role });

  it.each([
    ['owner', 'admin', 'MEMBER', 200],
    ['owner', 'member', 'ADMIN', 200],
    ['owner', 'member', 'OWNER', 400],
    ['owner', 'owner', 'MEMBER', 403],
    ['admin', 'member', 'MANAGER', 200],
    ['admin', 'member', 'ADMIN', 403],
    ['admin', 'admin', 'MEMBER', 403],
    ['admin', 'admin2', 'MEMBER', 403],
    ['admin', 'owner', 'MEMBER', 403],
    ['manager', 'member', 'MANAGER', 403],
    ['member', 'member', 'ADMIN', 403],
  ])('%s changing %s to %s returns %i', async (actor, target, role, status) => {
    const before = await roleOf(target);
    expect((await setRole(actor, target, role)).status).toBe(status);
    expect(await roleOf(target)).toBe(status === 200 ? role : before);
  });

  it('transfers ownership, and only for the owner', async () => {
    const transfer = (agent, name) => agent.post(`${url}/transfer`).send({ userId: id(name) });
    expect((await transfer(people.admin, 'admin')).status).toBe(403);
    expect((await transfer(people.owner, 'outsider')).status).toBe(404);
    expect((await transfer(people.owner, 'owner')).status).toBe(400);
    expect((await transfer(people.owner, 'member')).status).toBe(200);
    expect(await roleOf('member')).toBe('OWNER');
    expect(await roleOf('owner')).toBe('ADMIN');
    const stored = await prisma.team.findUnique({ where: { id: team.id } });
    expect(stored.ownerId).toBe(id('member'));
    // Hand it back so cleanup rules stay simple.
    expect((await transfer(people.member, 'owner')).status).toBe(200);
  });
});

describe('removing people', () => {
  it.each([
    ['member', 'manager', 403],
    ['manager', 'member', 403],
    ['admin', 'admin2', 403],
    ['admin', 'owner', 409],
    ['admin', 'manager', 204],
    ['owner', 'admin', 204],
    ['owner', 'owner', 409],
    ['member', 'member', 204],
    ['admin', 'admin', 204],
    ['owner', 'outsider', 404],
  ])('%s removing %s returns %i', async (actor, target, status) => {
    const response = await people[actor].delete(`${url}/members/${id(target)}`);
    expect(response.status).toBe(status);
    if (status === 204) expect((await people[target].get(url)).status).toBe(404);
  });

  it('removes project access and unassigns work, but keeps the tasks', async () => {
    const userId = id('member');
    const project = await prisma.project.create({
      data: {
        teamId: team.id,
        name: 'P',
        members: { create: { userId } },
        tasks: { create: { title: 'T', assigneeId: userId } },
      },
    });
    await people.owner.delete(`${url}/members/${userId}`);
    expect(await prisma.projectMember.count({ where: { projectId: project.id } })).toBe(0);
    const task = await prisma.task.findFirst({ where: { projectId: project.id } });
    expect(task.assigneeId).toBeNull();
  });
});

describe('invitations', () => {
  const invite = (actor, name, role = 'MEMBER') =>
    people[actor].post(`${url}/invitations`).send({ email: sandbox.email(name), role });
  const accept = (name, token) => people[name].post('/api/invitations/accept').send({ token });
  const preview = (token) => request(app).post('/api/invitations/preview').send({ token });

  it.each([
    ['owner', 'ADMIN', 201],
    ['admin', 'MANAGER', 201],
    ['admin', 'ADMIN', 403],
    ['manager', 'MEMBER', 403],
    ['member', 'MEMBER', 403],
    ['owner', 'OWNER', 400],
  ])('%s inviting as %s returns %i', async (actor, role, status) => {
    expect((await invite(actor, 'outsider', role)).status).toBe(status);
  });

  it('stores only a hash and never lists the token', async () => {
    const { token } = (await invite('owner', 'outsider')).body.data;
    const stored = await prisma.teamInvitation.findFirst({ where: { teamId: team.id } });
    expect(JSON.stringify(stored)).not.toContain(token);
    const listed = await people.admin.get(`${url}/invitations`);
    expect(listed.body.data.invitations).toHaveLength(1);
    expect(JSON.stringify(listed.body)).not.toMatch(/token/i);
    expect((await people.manager.get(`${url}/invitations`)).status).toBe(403);
  });

  it('can be previewed without an account and accepted once', async () => {
    const { token } = (await invite('owner', 'outsider', 'MANAGER')).body.data;
    expect((await preview(token)).body.data.invitation).toMatchObject({
      teamName: 'Rocket',
      role: 'MANAGER',
    });
    expect((await request(app).post('/api/invitations/accept').send({ token })).status).toBe(401);
    expect((await accept('outsider', token)).body.data.teamId).toBe(team.id);
    expect(await roleOf('outsider')).toBe('MANAGER');
    expect((await accept('outsider', token)).status).toBe(410);
  });

  it('admits one of two simultaneous requests', async () => {
    const { token } = (await invite('owner', 'outsider')).body.data;
    const results = await Promise.all([accept('outsider', token), accept('outsider', token)]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 410]);
  });

  it('rejects other accounts, bad tokens, expired and replaced links', async () => {
    const first = (await invite('owner', 'outsider')).body.data;
    expect((await accept('member', first.token)).status).toBe(403);
    expect((await accept('outsider', 'made-up')).status).toBe(404);

    const second = (await invite('owner', 'outsider')).body.data;
    expect((await preview(first.token)).status).toBe(404);

    await prisma.teamInvitation.update({
      where: { id: second.invitation.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await preview(second.token)).status).toBe(410);
    expect((await accept('outsider', second.token)).status).toBe(410);
    expect(await roleOf('outsider')).toBeUndefined();
  });

  it('refuses existing members and supports revoking', async () => {
    expect((await invite('owner', 'member')).status).toBe(409);
    const asAdmin = (await invite('owner', 'outsider', 'ADMIN')).body.data;
    const revoke = (actor) => people[actor].delete(`${url}/invitations/${asAdmin.invitation.id}`);
    expect((await revoke('manager')).status).toBe(403);
    expect((await revoke('admin')).status).toBe(403);
    expect((await revoke('owner')).status).toBe(204);
    expect((await accept('outsider', asAdmin.token)).status).toBe(404);
  });
});
