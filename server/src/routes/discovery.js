import { Router } from 'express';
import { z } from 'zod';
import { requiredText } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createFeed, readFeed, removeFeed } from '../services/calendarFeed.js';
import { getCalendar, listSearchOptions, search } from '../services/discovery.js';
import { searchTasks } from '../services/tasks.js';
import { searchTasksQuerySchema } from './schemas.js';

const MAX_DAYS = 62;
const day = z.iso.date('Enter a valid date');

const calendarSchema = z
  .object({ from: day, to: day, mine: z.stringbool().default(false) })
  .refine(({ from, to }) => {
    const days = (new Date(to) - new Date(from)) / (24 * 60 * 60_000);
    return days >= 0 && days <= MAX_DAYS;
  }, `Choose a range of up to ${MAX_DAYS} days`);
const searchSchema = z.object({ q: requiredText('Search', 200) });

/** Views across every project a person can open. */
export const calendarRouter = Router();
calendarRouter.get('/', requireAuth, async (req, res) => {
  res.json({ data: await getCalendar(req.user.id, calendarSchema.parse(req.query)) });
});

/** Opened by calendar apps, which cannot sign in: the secret in the address is the permission. */
calendarRouter.get('/feed/:token.ics', async (req, res) => {
  res.type('text/calendar').send(await readFeed(req.params.token));
});

calendarRouter.get('/feed', requireAuth, (req, res) => {
  res.json({ data: { active: req.user.calendarTokenHash !== null } });
});

calendarRouter.post('/feed', requireAuth, async (req, res) => {
  res.status(201).json({ data: { token: await createFeed(req.user.id) } });
});

calendarRouter.delete('/feed', requireAuth, async (req, res) => {
  await removeFeed(req.user.id);
  res.status(204).end();
});

export const searchRouter = Router();
searchRouter.get('/', requireAuth, async (req, res) => {
  res.json({ data: await search(req.user.id, searchSchema.parse(req.query).q) });
});

searchRouter.get('/tasks', requireAuth, async (req, res) => {
  res.json({ data: await searchTasks(req.user.id, searchTasksQuerySchema.parse(req.query)) });
});

searchRouter.get('/options', requireAuth, async (req, res) => {
  res.json({ data: await listSearchOptions(req.user.id) });
});
