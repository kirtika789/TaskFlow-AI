import { Router } from 'express';
import { z } from 'zod';
import { parseId } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import * as notifications from '../services/notifications.js';

const querySchema = z.object({
  unread: z.stringbool().default(false),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

/** Everyone sees and changes only their own notifications. */
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res) => {
  const query = querySchema.parse(req.query);
  res.json({ data: await notifications.listNotifications(req.user.id, query) });
});

notificationsRouter.patch('/read-all', async (req, res) => {
  res.json({ data: await notifications.markAllRead(req.user.id) });
});

notificationsRouter.patch('/:id/read', async (req, res) => {
  const id = parseId(req.params.id, 'Notification not found');
  res.json({ data: await notifications.markRead(req.user.id, id) });
});
