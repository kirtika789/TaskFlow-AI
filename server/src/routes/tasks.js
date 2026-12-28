import { Router } from 'express';
import { forbidden } from '../lib/errors.js';
import { parseBody, parseId } from '../lib/validate.js';
import { getSocketId, requireAuth } from '../middleware/auth.js';
import { getTaskAccess } from '../services/access.js';
import { addDependency, removeDependency } from '../services/dependencies.js';
import * as tasks from '../services/tasks.js';
import * as schemas from './schemas.js';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

/** Tasks assigned to the signed-in person, across all projects. */
tasksRouter.get('/', async (req, res) => {
  const query = schemas.myTasksQuerySchema.parse(req.query);
  res.json({ data: await tasks.listMyTasks(req.user.id, query) });
});

// Everything below requires access to the task's project.
const task = Router({ mergeParams: true });
tasksRouter.use(
  '/:taskId',
  async (req, _res, next) => {
    const taskId = parseId(req.params.taskId, 'Task not found');
    req.access = {
      ...(await getTaskAccess(taskId, req.user.id)),
      socketId: getSocketId(req),
    };
    next();
  },
  task,
);

function requireContribute(req, _res, next) {
  if (!req.access.canContribute) throw forbidden('You can only update tasks assigned to you');
  next();
}

task.get('/', async (req, res) => {
  res.json({ data: { task: await tasks.getTask(req.access) } });
});

task.patch('/', requireContribute, async (req, res) => {
  const input = parseBody(schemas.updateTaskSchema, req);
  res.json({ data: { task: await tasks.updateTask(req.access, input) } });
});

task.post('/move', requireContribute, async (req, res) => {
  const input = parseBody(schemas.moveTaskSchema, req);
  res.json({ data: { task: await tasks.moveTask(req.access, input) } });
});

function requireManage(req, _res, next) {
  if (!req.access.canManage) throw forbidden();
  next();
}

task.delete('/', requireManage, async (req, res) => {
  await tasks.deleteTask(req.access);
  res.status(204).end();
});

task.post('/dependencies', requireManage, async (req, res) => {
  const { dependsOnId } = parseBody(schemas.dependencySchema, req);
  await addDependency(req.access, dependsOnId);
  res.status(201).json({ data: { task: await tasks.getTask(req.access) } });
});

task.delete('/dependencies/:id', requireManage, async (req, res) => {
  await removeDependency(req.access, parseId(req.params.id, 'That dependency no longer exists'));
  res.status(204).end();
});

task.post('/subtasks', requireContribute, async (req, res) => {
  const input = parseBody(schemas.createSubtaskSchema, req);
  res.status(201).json({ data: { subtask: await tasks.createSubtask(req.access, input) } });
});

task.patch('/subtasks/:id', requireContribute, async (req, res) => {
  const id = parseId(req.params.id, 'Subtask not found');
  const input = parseBody(schemas.updateSubtaskSchema, req);
  res.json({ data: { subtask: await tasks.updateSubtask(req.access, id, input) } });
});

task.delete('/subtasks/:id', requireContribute, async (req, res) => {
  await tasks.deleteSubtask(req.access, parseId(req.params.id, 'Subtask not found'));
  res.status(204).end();
});

task.get('/comments', async (req, res) => {
  const query = schemas.pageQuerySchema.parse(req.query);
  res.json({ data: await tasks.listComments(req.access, query) });
});

// Anyone who can see the task can comment on it.
task.post('/comments', async (req, res) => {
  const input = parseBody(schemas.commentSchema, req);
  res.status(201).json({ data: { comment: await tasks.createComment(req.access, input) } });
});

task.delete('/comments/:id', async (req, res) => {
  await tasks.deleteComment(req.access, parseId(req.params.id, 'Comment not found'));
  res.status(204).end();
});
