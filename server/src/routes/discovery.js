import { Router } from 'express';
import { z } from 'zod';
import { requiredText } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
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
