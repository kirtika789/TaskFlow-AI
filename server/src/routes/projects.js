import { Router } from 'express';
import { forbidden } from '../lib/errors.js';
import { parseBody, parseId } from '../lib/validate.js';
import { getSocketId, requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { getProjectAccess } from '../services/access.js';
import { listActivity } from '../services/activity.js';
import { saveColumns } from '../services/columns.js';
import * as projects from '../services/projects.js';
import { deleteReport, generateReport, listReports } from '../services/reports.js';
import { createTask, listProjectTasks } from '../services/tasks.js';
import * as schemas from './schemas.js';

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

projectsRouter.post('/', async (req, res) => {
  const input = parseBody(schemas.createProjectSchema, req);
  res.status(201).json({ data: { project: await projects.createProject(req.user.id, input) } });
});

projectsRouter.get('/', async (req, res) => {
  const filters = schemas.projectQuerySchema.parse(req.query);
  res.json({ data: { projects: await projects.listProjects(req.user.id, filters) } });
});

// Everything below requires access to the project in the URL.
const project = Router({ mergeParams: true });
projectsRouter.use(
  '/:projectId',
  async (req, _res, next) => {
    const projectId = parseId(req.params.projectId, 'Project not found');
    req.access = {
      ...(await getProjectAccess(projectId, req.user.id)),
      socketId: getSocketId(req),
    };
    next();
  },
  project,
);

function requireManage(req, _res, next) {
  if (!req.access.canManage) throw forbidden();
  next();
}
const memberId = (req) => parseId(req.params.userId, 'That person is not in this project');

project.get('/', async (req, res) => {
  const { projectId, userId } = req.access;
  res.json({ data: { project: await projects.getProject(projectId, userId) } });
});

project.patch('/', requireManage, async (req, res) => {
  const input = parseBody(schemas.updateProjectSchema, req);
  res.json({ data: { project: await projects.updateProject(req.access, input) } });
});

project.delete('/', async (req, res) => {
  if (!req.access.canDelete) throw forbidden('Only team owners and admins can delete projects');
  await projects.deleteProject(req.access);
  res.status(204).end();
});

project.get('/members', async (req, res) => {
  res.json({ data: { members: await projects.listProjectMembers(req.access.projectId) } });
});

project.post('/members', requireManage, async (req, res) => {
  const input = parseBody(schemas.addMemberSchema, req);
  res.status(201).json({ data: { member: await projects.addProjectMember(req.access, input) } });
});

project.patch('/members/:userId', requireManage, async (req, res) => {
  const { role } = parseBody(schemas.memberRoleSchema, req);
  const member = await projects.changeProjectRole(req.access, memberId(req), role);
  res.json({ data: { member } });
});

project.delete('/members/:userId', requireManage, async (req, res) => {
  await projects.removeProjectMember(req.access, memberId(req));
  res.status(204).end();
});

project.put('/columns', requireManage, async (req, res) => {
  const { projectId, userId } = req.access;
  await saveColumns(req.access, parseBody(schemas.columnsSchema, req).columns);
  res.json({ data: { project: await projects.getProject(projectId, userId) } });
});

project.get('/activity', async (req, res) => {
  const query = schemas.pageQuerySchema.parse(req.query);
  res.json({ data: await listActivity(req.access.projectId, query) });
});

project.get('/tasks', async (req, res) => {
  const filters = schemas.projectTasksQuerySchema.parse(req.query);
  res.json({ data: { tasks: await listProjectTasks(req.access.projectId, filters) } });
});

project.post('/tasks', requireManage, async (req, res) => {
  const input = parseBody(schemas.createTaskSchema, req);
  res.status(201).json({ data: { task: await createTask(req.access, input) } });
});

project.get('/reports', async (req, res) => {
  res.json({ data: { reports: await listReports(req.access.projectId) } });
});

project.post('/reports', requireManage, aiLimiter, async (req, res) => {
  res.status(201).json({ data: { report: await generateReport(req.access) } });
});

project.delete('/reports/:reportId', requireManage, async (req, res) => {
  await deleteReport(req.access, parseId(req.params.reportId, 'Report not found'));
  res.status(204).end();
});
