import { Router } from 'express';
import { z } from 'zod';
import { parseId } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { getProjectAccess } from '../services/access.js';
import { getOverview, getProjectAnalytics } from '../services/analytics.js';

const overviewSchema = z.object({ teamId: z.uuid('Choose a team').optional() });

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

analyticsRouter.get('/overview', async (req, res) => {
  const query = overviewSchema.parse(req.query);
  res.json({ data: { analytics: await getOverview(req.user.id, query) } });
});

analyticsRouter.get('/projects/:projectId', async (req, res) => {
  const projectId = parseId(req.params.projectId, 'Project not found');
  await getProjectAccess(projectId, req.user.id);
  res.json({ data: { analytics: await getProjectAnalytics(projectId) } });
});
