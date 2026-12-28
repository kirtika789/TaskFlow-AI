import { createHash } from 'node:crypto';
import { Router } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { DEMO_DOMAIN, isDemo } from '../lib/demo.js';
import { conflict, invalidField, unauthorized } from '../lib/errors.js';
import { hashPassword, newPasswordSchema, verifyPassword } from '../lib/passwords.js';
import { prisma } from '../lib/prisma.js';
import { isTimeZone } from '../lib/timezone.js';
import { createSocketToken, endSession, startSession } from '../lib/session.js';
import { emailSchema, parseBody, requiredText } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createLimiter } from '../middleware/rateLimit.js';
import { disconnectUser } from '../realtime.js';
import { createDemo } from '../services/demo.js';

const FIFTEEN_MINUTES = 15 * 60_000;
export const AVATAR_COLORS = ['teal', 'sky', 'violet', 'rose', 'amber', 'slate'];

const currentPassword = z.string({ error: 'Enter your password' }).min(1, 'Enter your password');

const timeZone = z.string().max(64).refine(isTimeZone, 'Choose a time zone from the list');

const registerSchema = z.object({
  name: requiredText('Name', 100),
  // Demo accounts are deleted after a day, so nobody may sign up with their address.
  email: emailSchema.refine((email) => !email.endsWith(DEMO_DOMAIN), 'Use another address'),
  password: newPasswordSchema,
  // Sent by the browser. An unknown name must not stop anyone from signing up.
  timeZone: timeZone.optional().catch(undefined),
});
const loginSchema = z.object({ email: emailSchema, password: currentPassword });
const profileSchema = z
  .object({ name: requiredText('Name', 100), avatar: z.enum(AVATAR_COLORS), timeZone })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');
const passwordSchema = z.object({ currentPassword, newPassword: newPasswordSchema });

const demoSchema = z.object({
  timeZone: timeZone.default(env.APP_TIMEZONE).catch(env.APP_TIMEZONE),
});

const demoLimiter = createLimiter({
  name: 'demo',
  windowMs: 60 * 60_000,
  limit: env.NODE_ENV === 'test' ? 10_000 : 10,
});
const accountLimiter = createLimiter({
  name: 'account',
  windowMs: FIFTEEN_MINUTES,
  limit: env.NODE_ENV === 'test' ? 10_000 : 50,
});

/** Slows password guessing. Keyed by address and account, so nobody can lock out others. */
const accountKey = (req) => {
  const account =
    req.user?.id ??
    String(req.body?.email ?? '')
      .trim()
      .toLowerCase();
  return createHash('sha256').update(account).digest('hex').slice(0, 32);
};
const guessLimiter = [
  createLimiter({
    name: 'guess',
    windowMs: FIFTEEN_MINUTES,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${accountKey(req)}`,
  }),
  // Also holds when the guesses come from many addresses, or from invented ones.
  createLimiter({
    name: 'guess-account',
    windowMs: FIFTEEN_MINUTES,
    limit: 50,
    skipSuccessfulRequests: true,
    keyGenerator: accountKey,
  }),
];

const toProfile = ({ id, name, email, avatar, timeZone, createdAt }) => ({
  id,
  name,
  email,
  avatar,
  timeZone: timeZone ?? env.APP_TIMEZONE,
  createdAt,
  isDemo: isDemo({ email }),
});

export const authRouter = Router();

authRouter.post('/register', accountLimiter, async (req, res) => {
  const { password, ...input } = parseBody(registerSchema, req);
  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await prisma.user.create({ data: { ...input, passwordHash } });
  } catch (error) {
    if (error.code === 'P2002') throw conflict('An account with this email already exists');
    throw error;
  }
  startSession(res, user);
  res.status(201).json({ data: { user: toProfile(user) } });
});

authRouter.post('/login', accountLimiter, guessLimiter, async (req, res) => {
  const { email, password } = parseBody(loginSchema, req);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!(await verifyPassword(password, user?.passwordHash))) {
    throw unauthorized('Incorrect email or password');
  }
  startSession(res, user);
  res.json({ data: { user: toProfile(user) } });
});

authRouter.post('/demo', demoLimiter, async (req, res) => {
  const user = await createDemo(parseBody(demoSchema, req).timeZone);
  startSession(res, user);
  res.status(201).json({ data: { user: toProfile(user) } });
});

authRouter.get('/socket-token', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ data: { token: createSocketToken(req.user) } });
});

authRouter.post('/logout', (_req, res) => {
  endSession(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ data: { user: toProfile(req.user) } });
});

authRouter.patch('/me', requireAuth, async (req, res) => {
  const data = parseBody(profileSchema, req);
  const user = await prisma.user.update({ where: { id: req.user.id }, data });
  res.json({ data: { user: toProfile(user) } });
});

/** Signs out every other device by raising tokenVersion, then renews this session. */
authRouter.put('/me/password', requireAuth, guessLimiter, async (req, res) => {
  const input = parseBody(passwordSchema, req);
  if (!(await verifyPassword(input.currentPassword, req.user.passwordHash))) {
    // Not a 401: the session itself is still valid.
    throw invalidField('currentPassword', 'Your current password is incorrect');
  }
  const passwordHash = await hashPassword(input.newPassword);
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: { passwordHash, tokenVersion: { increment: 1 } },
  });
  disconnectUser(user.id);
  startSession(res, user);
  res.json({ data: { user: toProfile(user) } });
});
