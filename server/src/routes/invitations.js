import { Router } from 'express';
import { z } from 'zod';
import { parseBody } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { acceptInvitation, previewInvitation } from '../services/invitations.js';

// Tokens travel in the body, never the URL, so they stay out of access logs.
const tokenSchema = z.object({
  token: z
    .string({ error: 'This invitation link is incomplete' })
    .min(1, 'This invitation link is incomplete')
    .max(200, 'This invitation link is not valid'),
});

export const invitationsRouter = Router();

/** Public, so an invited person can see the team before creating an account. */
invitationsRouter.post('/preview', async (req, res) => {
  const { token } = parseBody(tokenSchema, req);
  res.json({ data: { invitation: await previewInvitation(token) } });
});

invitationsRouter.post('/accept', requireAuth, async (req, res) => {
  const { token } = parseBody(tokenSchema, req);
  res.json({ data: await acceptInvitation(token, req.user) });
});
