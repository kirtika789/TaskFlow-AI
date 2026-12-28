import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { createApp } from '../src/app.js';
import { app, createSandbox, PASSWORD } from './helpers.js';

const sandbox = createSandbox();
beforeAll(sandbox.setup);
afterAll(sandbox.cleanup);

const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });
const cookieOf = (response) => response.headers['set-cookie'][0].split(';')[0];
const me = (cookie) => request(app).get('/api/auth/me').set('Cookie', cookie);

describe('registration', () => {
  it('creates an account with a hashed password and a protected cookie', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: ' Asha ', email: sandbox.email('ASHA').toUpperCase(), password: PASSWORD });
    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({ name: 'Asha', email: sandbox.email('asha') });
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|tokenVersion/);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/);
    const stored = await prisma.user.findUnique({ where: { email: sandbox.email('asha') } });
    expect(stored.passwordHash).toMatch(/^\$2b\$/);
  });

  it('rejects a duplicate email regardless of case', async () => {
    await sandbox.signUp('dup');
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other', email: sandbox.email('dup').toUpperCase(), password: PASSWORD });
    expect(response.status).toBe(409);
  });

  it.each([
    ['name', { name: '  ' }],
    ['email', { email: 'nope' }],
    ['password', { password: 'short' }],
    ['password', { password: 'é'.repeat(40) }],
  ])('reports an invalid %s', async (field, override) => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: sandbox.email('bad'), password: PASSWORD, ...override });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe(field);
  });

  it('handles a missing body', async () => {
    expect((await request(app).post('/api/auth/register')).status).toBe(400);
  });
});

describe('login and sessions', () => {
  it('signs in, reads the profile and signs out', async () => {
    await sandbox.signUp('login');
    const agent = request.agent(app);
    const credentials = { email: sandbox.email('login'), password: PASSWORD };
    expect((await agent.post('/api/auth/login').send(credentials)).status).toBe(200);
    expect((await agent.get('/api/auth/me')).body.data.user.email).toBe(credentials.email);
    expect((await agent.post('/api/auth/logout')).status).toBe(204);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('gives the same answer for a wrong password and an unknown account', async () => {
    await sandbox.signUp('same');
    const wrong = await login(sandbox.email('same'), 'wrong password');
    const unknown = await login(sandbox.email('nobody'), 'wrong password');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('blocks repeated wrong passwords for one account only', async () => {
    await sandbox.signUp('guess');
    await sandbox.signUp('bystander');
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await login(sandbox.email('guess'), 'wrong password')).status).toBe(401);
    }
    expect((await login(sandbox.email('guess'), PASSWORD)).status).toBe(429);
    expect((await login(sandbox.email('bystander'), PASSWORD)).status).toBe(200);
  });

  it('limits wrong passwords for one account across many addresses', async () => {
    await sandbox.signUp('spread');
    const proxied = createApp().set('trust proxy', 1);
    const guess = (address, password) =>
      request(proxied)
        .post('/api/auth/login')
        .set('X-Forwarded-For', address)
        .send({ email: sandbox.email('spread'), password });
    for (let batch = 0; batch < 5; batch += 1) {
      const answers = await Promise.all(
        Array.from({ length: 10 }, (_, i) => guess(`198.51.100.${batch * 10 + i}`, 'wrong one')),
      );
      expect(answers.every((answer) => answer.status === 401)).toBe(true);
    }
    expect((await guess('203.0.113.7', PASSWORD)).status).toBe(429);
  });

  it('rejects missing, altered, expired and unsigned tokens', async () => {
    const { user } = await sandbox.signUp('tokens');
    const sign = (secret, options) =>
      jwt.sign({ ver: 0 }, secret, {
        subject: user.id,
        issuer: 'taskflow-ai',
        audience: 'taskflow-session',
        expiresIn: '1h',
        ...options,
      });
    const secret = process.env.JWT_SECRET;
    const status = async (token) => (await me(`taskflow_session=${token}`)).status;
    expect(await status(sign(secret))).toBe(200);
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect(await status(sign('another-secret-another-secret-123'))).toBe(401);
    expect(await status(sign(secret, { expiresIn: -10 }))).toBe(401);
    expect(await status(sign(secret, { audience: 'something-else' }))).toBe(401);
    expect(await status(sign('', { algorithm: 'none' }))).toBe(401);
  });

  it('blocks state changes sent from other sites', async () => {
    const agent = await sandbox.signUp('csrf');
    const from = (origin) =>
      agent.patch('/api/auth/me').set('Origin', origin).send({ name: 'Changed' });
    expect((await from('https://evil.example')).status).toBe(403);
    expect((await from('http://localhost:5173')).status).toBe(200);
  });
});

describe('profile', () => {
  it('updates only the allowed fields', async () => {
    const agent = await sandbox.signUp('profile');
    const response = await agent
      .patch('/api/auth/me')
      .send({ name: 'New Name', avatar: 'rose', email: 'stolen@example.test', tokenVersion: 9 });
    expect(response.body.data.user).toMatchObject({
      name: 'New Name',
      avatar: 'rose',
      email: sandbox.email('profile'),
    });
    expect((await agent.patch('/api/auth/me').send({ avatar: 'https://x.test' })).status).toBe(400);
    expect((await agent.patch('/api/auth/me').send({})).status).toBe(400);
  });

  it('changes the password and signs out other devices', async () => {
    const agent = await sandbox.signUp('pwd');
    const other = cookieOf(await login(sandbox.email('pwd'), PASSWORD));
    const change = (currentPassword) =>
      agent.put('/api/auth/me/password').send({ currentPassword, newPassword: 'a new password' });

    const rejected = await change('wrong password');
    expect(rejected.status).toBe(400);
    expect(rejected.body.error.details[0].field).toBe('currentPassword');

    expect((await change(PASSWORD)).status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await me(other)).status).toBe(401);
    expect((await login(sandbox.email('pwd'), PASSWORD)).status).toBe(401);
    expect((await login(sandbox.email('pwd'), 'a new password')).status).toBe(200);
  });
});

describe('time zone', () => {
  it('is taken from the browser at registration and can be changed', async () => {
    const register = (name, timeZone) =>
      request(app)
        .post('/api/auth/register')
        .send({ name, email: sandbox.email(name), password: PASSWORD, timeZone });
    const first = await register('zone', 'Europe/London');
    expect(first.body.data.user.timeZone).toBe('Europe/London');
    // An unknown zone from an unusual browser must not block signing up.
    const second = await register('oddzone', 'Mars/Base');
    expect(second.status).toBe(201);
    expect(second.body.data.user.timeZone).toBeTruthy();

    const patch = (timeZone) =>
      request(app)
        .patch('/api/auth/me')
        .set('Cookie', cookieOf(first))
        .set('Origin', process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
        .send({ timeZone });
    expect((await patch('Mars/Base')).status).toBe(400);
    expect((await patch('Asia/Tokyo')).body.data.user.timeZone).toBe('Asia/Tokyo');
    expect((await me(cookieOf(first))).body.data.user.timeZone).toBe('Asia/Tokyo');
  });
});
