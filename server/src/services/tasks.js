import { assertDateOrder, fromDate, toDate } from '../lib/dates.js';
import { conflict, forbidden, invalidField, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { visibleProjects } from './access.js';
import { recordActivity } from './activity.js';
import { lockProject } from './projects.js';

const POSITION_GAP = 1024;
const SMALLEST_GAP = 0.001;
/** What an assignee may change without being able to manage the project. */
const ASSIGNEE_FIELDS = new Set(['status', 'description', 'estimatedHours']);

const person = { select: { id: true, name: true, avatar: true } };
const boardOrder = [{ position: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }];
const summaryInclude = {
  assignee: person,
  project: { select: { id: true, name: true } },
  subtasks: { select: { isCompleted: true } },
  _count: { select: { comments: true } },
};

function toSummary({ subtasks, _count, ...task }) {
  return {
    ...task,
    startDate: fromDate(task.startDate),
    dueDate: fromDate(task.dueDate),
    estimatedHours: task.estimatedHours === null ? null : Number(task.estimatedHours),
    subtaskCount: subtasks.length,
    subtaskDoneCount: subtasks.filter((subtask) => subtask.isCompleted).length,
    commentCount: _count.comments,
  };
}

const findSummary = async (tx, id) =>
  toSummary(await tx.task.findUniqueOrThrow({ where: { id }, include: summaryInclude }));

function buildQuery({ q, status, priority, assigneeId, sort, order }) {
  const matches = { contains: q, mode: 'insensitive' };
  return {
    where: {
      status,
      priority,
      assigneeId: assigneeId === 'unassigned' ? null : assigneeId,
      ...(q && { OR: [{ title: matches }, { description: matches }] }),
    },
    orderBy:
      sort === 'position'
        ? boardOrder
        : [{ [sort]: sort === 'dueDate' ? { sort: order, nulls: 'last' } : order }, { id: 'asc' }],
  };
}

export async function listProjectTasks(projectId, filters) {
  const { where, orderBy } = buildQuery(filters);
  const tasks = await prisma.task.findMany({
    where: { ...where, projectId },
    include: summaryInclude,
    orderBy,
  });
  return tasks.map(toSummary);
}

export async function listMyTasks(userId, { page, pageSize, open, ...filters }) {
  const { where, orderBy } = buildQuery(filters);
  const scope = {
    AND: [where, open ? { status: { not: 'DONE' } } : {}],
    assigneeId: userId,
    project: visibleProjects(userId),
  };
  const [total, tasks] = await prisma.$transaction([
    prisma.task.count({ where: scope }),
    prisma.task.findMany({
      where: scope,
      include: summaryInclude,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { tasks: tasks.map(toSummary), page, pageSize, total };
}

export async function getTask({ taskId, canManage, canContribute }) {
  const task = await findSummary(prisma, taskId);
  const subtasks = await prisma.subtask.findMany({
    where: { taskId },
    select: { id: true, title: true, isCompleted: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return { ...task, subtasks, permissions: { canManage, canContribute } };
}

async function assertAssignable(tx, projectId, assigneeId) {
  if (!assigneeId) return;
  const member = await tx.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: assigneeId } },
  });
  if (!member) throw invalidField('assigneeId', 'Tasks can only be assigned to project members');
}

/**
 * Works out where a task goes in a column: before `beforeId`, or last. Normally only the moved
 * task changes. The column is renumbered when repeated inserts leave no room between two
 * neighbours. Requires the project lock.
 */
async function findPosition(tx, { projectId, status, taskId, beforeId }) {
  const column = await tx.task.findMany({
    where: { projectId, status, ...(taskId && { id: { not: taskId } }) },
    select: { id: true, position: true },
    orderBy: boardOrder,
  });
  const index = beforeId ? column.findIndex((task) => task.id === beforeId) : column.length;
  if (index === -1) throw conflict('The board has changed. Refresh it and try again.');

  const previous = column[index - 1]?.position;
  const next = column[index]?.position;
  if (next === undefined) return (previous ?? 0) + POSITION_GAP;
  if (previous === undefined) return next - POSITION_GAP;
  if (next - previous > SMALLEST_GAP) return (previous + next) / 2;

  for (const [offset, task] of column.entries()) {
    const slot = offset < index ? offset + 1 : offset + 2;
    await tx.task.update({ where: { id: task.id }, data: { position: slot * POSITION_GAP } });
  }
  return (index + 1) * POSITION_GAP;
}

/** Keeps the first completion time when a finished task is only reordered. */
const completionFor = (status, current) =>
  status === 'DONE' ? (current?.completedAt ?? new Date()) : null;

/** Requires the project lock. */
export async function insertTask(tx, { userId, projectId }, input) {
  return tx.task.create({
    data: {
      ...input,
      startDate: toDate(input.startDate),
      dueDate: toDate(input.dueDate),
      projectId,
      createdBy: userId,
      completedAt: completionFor(input.status),
      position: await findPosition(tx, { projectId, status: input.status }),
    },
  });
}

export function createTask(access, input) {
  const { userId, projectId } = access;
  assertDateOrder(input);
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    await assertAssignable(tx, projectId, input.assigneeId);
    const task = await insertTask(tx, access, input);
    await recordActivity(tx, {
      userId,
      projectId,
      taskId: task.id,
      action: 'task.created',
      metadata: { title: task.title },
    });
    return findSummary(tx, task.id);
  });
}

/** Re-reads the task after taking the lock, because it may have changed since the access check. */
async function lockTask(tx, { projectId, taskId }) {
  await lockProject(tx, projectId);
  const task = await tx.task.findUnique({ where: { id: taskId } });
  if (!task) throw notFound('Task not found');
  return task;
}

function logStatusChange(tx, { userId, projectId, taskId }, task, status) {
  if (task.status === status) return null;
  return recordActivity(tx, {
    userId,
    projectId,
    taskId,
    action: 'task.moved',
    metadata: { title: task.title, from: task.status, to: status },
  });
}

export function updateTask(access, input) {
  const { userId, projectId, taskId, canManage } = access;
  if (!canManage && Object.keys(input).some((field) => !ASSIGNEE_FIELDS.has(field))) {
    throw forbidden('You can only change the status, description and estimate of your tasks');
  }
  return prisma.$transaction(async (tx) => {
    const current = await lockTask(tx, access);
    assertDateOrder(input, current);
    if (input.assigneeId !== current.assigneeId) {
      await assertAssignable(tx, projectId, input.assigneeId);
    }
    const data = { ...input, startDate: toDate(input.startDate), dueDate: toDate(input.dueDate) };
    const { status } = input;
    if (status && status !== current.status) {
      data.position = await findPosition(tx, { projectId, status, taskId });
      data.completedAt = completionFor(status, current);
    }
    await tx.task.update({ where: { id: taskId }, data });

    if (status) await logStatusChange(tx, access, current, status);
    const fields = Object.keys(input).filter((field) => field !== 'status');
    if (fields.length > 0) {
      await recordActivity(tx, {
        userId,
        projectId,
        taskId,
        action: 'task.updated',
        metadata: { title: input.title ?? current.title, fields },
      });
    }
    return findSummary(tx, taskId);
  });
}

export const moveTask = (access, { status, beforeId }) =>
  prisma.$transaction(async (tx) => {
    const { projectId, taskId } = access;
    const current = await lockTask(tx, access);
    const position = await findPosition(tx, { projectId, status, taskId, beforeId });
    await tx.task.update({
      where: { id: taskId },
      data: { status, position, completedAt: completionFor(status, current) },
    });
    await logStatusChange(tx, access, current, status);
    return findSummary(tx, taskId);
  });

export const deleteTask = ({ userId, projectId, taskId, task }) =>
  prisma.$transaction(async (tx) => {
    await tx.task.delete({ where: { id: taskId } });
    await recordActivity(tx, {
      userId,
      projectId,
      action: 'task.deleted',
      metadata: { title: task.title },
    });
  });

const subtaskFields = { id: true, title: true, isCompleted: true };

export const createSubtask = ({ taskId }, { title }) =>
  prisma.subtask.create({ data: { taskId, title }, select: subtaskFields });

async function assertSubtask(taskId, id) {
  const subtask = await prisma.subtask.findFirst({ where: { id, taskId } });
  if (!subtask) throw notFound('Subtask not found');
}

export async function updateSubtask({ taskId }, id, data) {
  await assertSubtask(taskId, id);
  return prisma.subtask.update({ where: { id }, data, select: subtaskFields });
}

export async function deleteSubtask({ taskId }, id) {
  await assertSubtask(taskId, id);
  await prisma.subtask.delete({ where: { id } });
}

const commentFields = { id: true, content: true, createdAt: true, user: person };

/** Newest first. Pass the last id received as `cursor` to get older comments. */
export async function listComments({ taskId }, { cursor, limit }) {
  if (cursor && !(await prisma.comment.findFirst({ where: { id: cursor, taskId } }))) {
    throw invalidField('cursor', 'That comment no longer exists');
  }
  const comments = await prisma.comment.findMany({
    where: { taskId },
    select: commentFields,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  const page = comments.slice(0, limit);
  return { comments: page, nextCursor: comments.length > limit ? page.at(-1).id : null };
}

export const createComment = ({ userId, projectId, taskId, task }, { content }) =>
  prisma.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: { taskId, userId, content },
      select: commentFields,
    });
    await recordActivity(tx, {
      userId,
      projectId,
      taskId,
      action: 'comment.created',
      metadata: { title: task.title },
    });
    return comment;
  });

export async function deleteComment({ userId, taskId, canManage }, id) {
  const comment = await prisma.comment.findFirst({ where: { id, taskId } });
  if (!comment) throw notFound('Comment not found');
  if (!canManage && comment.userId !== userId) {
    throw forbidden('You can only delete your own comments');
  }
  await prisma.comment.delete({ where: { id } });
}
