import { Router } from 'express';
import { z } from 'zod';
import { ASSIGNABLE_ROLES } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';
import { emailSchema, parseBody, parseId, requiredText } from '../lib/validate.js';
import { loadMembership, requireAuth, requireCapability } from '../middleware/auth.js';
import * as invitations from '../services/invitations.js';
import * as teams from '../services/teams.js';

const teamSchema = z.object({
  name: requiredText('Team name', 100),
  description: z
    .string()
    .trim()
    .max(1000, 'Description must be 1000 characters or fewer')
    .transform((value) => value || null)
    .nullish(),
});
const roleSchema = z.object({ role: z.enum(ASSIGNABLE_ROLES, 'Choose a valid role') });
const inviteSchema = roleSchema.extend({ email: emailSchema });
const transferSchema = z.object({ userId: z.uuid('Choose a team member') });

export const teamsRouter = Router();
teamsRouter.use(requireAuth);

teamsRouter.post('/', async (req, res) => {
  const team = await teams.createTeam(req.user, parseBody(teamSchema, req));
  res.status(201).json({ data: { team } });
});

teamsRouter.get('/', async (req, res) => {
  res.json({ data: { teams: await teams.listTeams(req.user.id) } });
});

// Everything below requires membership of the team in the URL.
const team = Router({ mergeParams: true });
teamsRouter.use('/:teamId', loadMembership, team);

team.get('/', async (req, res) => {
  res.json({ data: { team: await teams.getTeam(req.membership.teamId, req.user.id) } });
});

team.patch('/', requireCapability('team:update'), async (req, res) => {
  const { teamId } = req.membership;
  await prisma.team.update({ where: { id: teamId }, data: parseBody(teamSchema.partial(), req) });
  res.json({ data: { team: await teams.getTeam(teamId, req.user.id) } });
});

team.delete('/', requireCapability('team:delete'), async (req, res) => {
  await prisma.team.delete({ where: { id: req.membership.teamId } });
  res.status(204).end();
});

team.post('/transfer', requireCapability('team:transfer'), async (req, res) => {
  await teams.transferOwnership(req.membership, parseBody(transferSchema, req).userId);
  res.json({ data: { team: await teams.getTeam(req.membership.teamId, req.user.id) } });
});

team.get('/members', async (req, res) => {
  res.json({ data: { members: await teams.listMembers(req.membership.teamId) } });
});

team.patch('/members/:userId', requireCapability('members:manage'), async (req, res) => {
  const userId = parseId(req.params.userId, 'That person is not in this team');
  const { role } = parseBody(roleSchema, req);
  res.json({ data: { member: await teams.changeRole(req.membership, userId, role) } });
});

// No capability check here: anyone may remove themselves. The service checks every other case.
team.delete('/members/:userId', async (req, res) => {
  const userId = parseId(req.params.userId, 'That person is not in this team');
  await teams.removeMember(req.membership, userId);
  res.status(204).end();
});

team.get('/invitations', requireCapability('members:manage'), async (req, res) => {
  const list = await invitations.listInvitations(req.membership.teamId);
  res.json({ data: { invitations: list } });
});

team.post('/invitations', requireCapability('members:manage'), async (req, res) => {
  const input = parseBody(inviteSchema, req);
  res.status(201).json({ data: await invitations.createInvitation(req.membership, input) });
});

team.delete('/invitations/:id', requireCapability('members:manage'), async (req, res) => {
  const id = parseId(req.params.id, 'Invitation not found');
  await invitations.revokeInvitation(req.membership, id);
  res.status(204).end();
});
