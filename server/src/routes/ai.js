import { Router } from 'express';
import { z } from 'zod';
import { optionalText, parseBody, parseId, requiredText } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createLimiter } from '../middleware/rateLimit.js';
import * as ai from '../services/ai.js';
import { isAIConfigured } from '../services/gemini.js';

const promptSchema = z.object({
  prompt: requiredText('Project idea', 4000).refine(
    (value) => value.length >= 10,
    'Describe the project in a few more words',
  ),
  projectId: z.uuid('Choose a project').nullish(),
});
const approvalSchema = z.object({
  projectId: z.uuid('Choose a project'),
  tasks: z
    .array(
      z.object({
        key: z.string().max(10),
        title: requiredText('Title', 200),
        description: optionalText('Description', 5000),
        priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], 'Choose a valid priority'),
        estimatedHours: z
          .number('Enter a number of hours')
          .min(0, 'Hours cannot be negative')
          .max(9999, 'Hours must be 9999 or fewer')
          .nullish(),
      }),
    )
    .min(1, 'Approve at least one task')
    .max(40)
    .refine(
      (tasks) => new Set(tasks.map((task) => task.key)).size === tasks.length,
      'Each suggestion can only be added once',
    ),
});
const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

/** Protects the shared free quota from one person using all of it. */
const generationLimiter = createLimiter({
  name: 'ai',
  windowMs: 60 * 60_000,
  limit: 20,
  keyGenerator: (req) => req.user.id,
});

export const aiRouter = Router();
aiRouter.use(requireAuth);

aiRouter.get('/status', (_req, res) => {
  res.json({ data: { configured: isAIConfigured() } });
});

aiRouter.post('/task-breakdown', generationLimiter, async (req, res) => {
  const input = parseBody(promptSchema, req);
  res.status(201).json({ data: { generation: await ai.generateBreakdown(req.user.id, input) } });
});

aiRouter.get('/history', async (req, res) => {
  res.json({ data: await ai.listHistory(req.user.id, pageSchema.parse(req.query)) });
});

aiRouter.get('/history/:id', async (req, res) => {
  const id = parseId(req.params.id, 'AI plan not found');
  res.json({ data: { generation: await ai.getGeneration(req.user.id, id) } });
});

aiRouter.post('/history/:id/tasks', async (req, res) => {
  const id = parseId(req.params.id, 'AI plan not found');
  const input = parseBody(approvalSchema, req);
  res.status(201).json({ data: await ai.addApprovedTasks(req.user.id, id, input) });
});
