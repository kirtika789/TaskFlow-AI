import { assertDateOrder, fromDate, toDate } from '../lib/dates.js';
import { conflict, forbidden, invalidField, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { visibleProjects } from './access.js';
import { recordActivity } from './activity.js';
import { attachmentFields } from './attachments.js';
import { assertReady } from './dependencies.js';
import { resolveColumn } from './columns.js';
import { changeProject, publish } from './events.js';
import { lockProject } from './projects.js';

const POSITION_GAP = 1024;
const SMALLEST_GAP = 0.001;
/** What an assignee may change without being able to manage the project. */
const ASSIGNEE_FIELDS = new Set(['status', 'columnId', 'description', 'estimatedHours']);

const person = { select: { id: true, name: true, avatar: true } };
const linkedTask = { select: { id: true, title: true, status: true } };
const columnName = { select: { id: true, name: true } };
const linkOrder = [{ createdAt: 'asc' }, { dependsOnId: 'asc' }];
const boardOrder = [{ position: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }];
const summaryInclude = {
  assignee: person,
  completer: person,
  column: columnName,
  project: { select: { id: true, name: true } },
  subtasks: { select: { isCompleted: true } },
  _count: { select: { comments: true, attachments: true } },
  dependsOn: { select: { dependsOn: linkedTask }, orderBy: linkOrder },
};

function toSummary({ subtasks, _count, dependsOn, ...task }) {
  return {
    ...task,
    dependsOn: dependsOn.map((link) => link.dependsOn),
    startDate: fromDate(task.startDate),
    dueDate: fromDate(task.dueDate),
    estimatedHours: task.estimatedHours === null ? null : Number(task.estimatedHours),
    subtaskCount: subtasks.length,
    subtaskDoneCount: subtasks.filter((subtask) => subtask.isCompleted).length,
    commentCount: _count.comments,
    attachmentCount: _count.attachments,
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

async function findPage(where, orderBy, { page, pageSize }) {
  const [total, tasks] = await prisma.$transaction([
    prisma.task.count({ where }),
    prisma.task.findMany({
      where,
      include: summaryInclude,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { tasks: tasks.map(toSummary), page, pageSize, total };
}

const unfinished = { status: { not: 'DONE' } };

export function listMyTasks(userId, { page, pageSize, open, ...filters }) {
  const { where, orderBy } = buildQuery(filters);
  const scope = {
    AND: [where, open ? unfinished : {}],
    assigneeId: userId,
    project: visibleProjects(userId),
  };
  return findPage(scope, orderBy, { page, pageSize });
}

/** Every task the person can open. The text is also looked for in comments and file names. */
export function searchTasks(userId, { page, pageSize, open, q, ...filters }) {
  const { teamId, projectId, dueFrom, dueTo, noDueDate, ...rest } = filters;
  const { where, orderBy } = buildQuery(rest);
  const matches = { contains: q, mode: 'insensitive' };
  const conditions = [where];
  if (open) conditions.push(unfinished);
  if (noDueDate) conditions.push({ dueDate: null });
  if (dueFrom || dueTo) conditions.push({ dueDate: { gte: toDate(dueFrom), lte: toDate(dueTo) } });
  if (q) {
    conditions.push({
      OR: [
        { title: matches },
        { description: matches },
        { comments: { some: { content: matches } } },
        { attachments: { some: { name: matches } } },
      ],
    });
  }
  const scope = { AND: conditions, project: { ...visibleProjects(userId), teamId, id: projectId } };
  return findPage(scope, orderBy, { page, pageSize });
}

export async function getTask({ taskId, canManage, canContribute }) {
  const task = await findSummary(prisma, taskId);
  const subtasks = await prisma.subtask.findMany({
    where: { taskId },
    select: { id: true, title: true, isCompleted: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const neededBy = await prisma.taskDependency.findMany({
    where: { dependsOnId: taskId },
    select: { task: linkedTask },
    orderBy: [{ createdAt: 'asc' }, { taskId: 'asc' }],
  });
  const attachments = await prisma.attachment.findMany({
    where: { taskId },
    select: attachmentFields,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return {
    ...task,
    subtasks,
    attachments,
    neededBy: neededBy.map((link) => link.task),
    permissions: { canManage, canContribute },
  };
}

/**
 * Anyone in the team can be given a task. People outside the project join it as contributors, so
 * they can open the task. Callers must already be allowed to manage the project.
 */
async function ensureAssignable(tx, { userId, projectId, project }, assigneeId) {
  if (!assigneeId) return;
  const inTeam = await tx.teamMember.findUnique({
    where: { teamId_userId: { teamId: project.teamId, userId: assigneeId } },
    select: { user: { select: { name: true } } },
  });
  if (!inTeam) throw invalidField('assigneeId', 'Tasks can only be assigned to people in the team');
  const { count } = await tx.projectMember.createMany({
    data: { projectId, userId: assigneeId },
    skipDuplicates: true,
  });
  if (count === 0) return;
  await recordActivity(tx, {
    userId,
    projectId,
    action: 'member.added',
    metadata: { userId: assigneeId, name: inTeam.user.name },
  });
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

/** Keeps who finished a task, and when, if it is only reordered afterwards. */
function completionFor(status, userId, current) {
  if (status !== 'DONE') return { completedAt: null, completedBy: null };
  if (current?.completedAt) return {};
  return { completedAt: new Date(), completedBy: userId };
}

/** Requires the project lock. */
export async function insertTask(tx, { userId, projectId }, input) {
  return tx.task.create({
    data: {
      ...input,
      startDate: toDate(input.startDate),
      dueDate: toDate(input.dueDate),
      projectId,
      createdBy: userId,
      columnId: await resolveColumn(tx, projectId, input),
      ...completionFor(input.status, userId),
      position: await findPosition(tx, { projectId, status: input.status }),
    },
  });
}

const notifyAssigned = (notify, task) =>
  notify({
    type: 'TASK_ASSIGNED',
    userIds: [task.assigneeId],
    taskId: task.id,
    message: `assigned you “${task.title}”`,
  });

const about = (type) => (task) => ({ type, taskId: task.id });

export function createTask(access, input) {
  const { userId, projectId } = access;
  assertDateOrder(input);
  return changeProject(access, about('task.created'), async (tx, notify) => {
    await lockProject(tx, projectId);
    await ensureAssignable(tx, access, input.assigneeId);
    const task = await insertTask(tx, access, input);
    await recordActivity(tx, {
      userId,
      projectId,
      taskId: task.id,
      action: 'task.created',
      metadata: { title: task.title },
    });
    await notifyAssigned(notify, task);
    return findSummary(tx, task.id);
  });
}

/** Re-reads the task after taking the lock, because it may have changed since the access check. */
async function lockTask(tx, { projectId, taskId }) {
  await lockProject(tx, projectId);
  const task = await tx.task.findUnique({ where: { id: taskId }, include: { column: columnName } });
  if (!task) throw notFound('Task not found');
  return task;
}

/** `before` and `after` are the task with its column. */
async function logStatusChange(tx, notify, { userId, projectId, taskId }, before, after) {
  const { status: from, column: fromColumn } = before;
  const { status: to, column: toColumn } = after;
  if (from === to && fromColumn?.id === toColumn?.id) return;
  await recordActivity(tx, {
    userId,
    projectId,
    taskId,
    action: 'task.moved',
    metadata: {
      title: after.title,
      from,
      to,
      fromName: fromColumn?.name,
      toName: toColumn?.name,
    },
  });
  if (to === 'DONE' && from !== 'DONE') {
    await notify({
      type: 'TASK_COMPLETED',
      userIds: [after.createdBy, after.assigneeId],
      taskId,
      message: `completed “${after.title}”`,
    });
  }
}

export function updateTask(access, input) {
  const { userId, projectId, taskId, canManage } = access;
  if (!canManage && Object.keys(input).some((field) => !ASSIGNEE_FIELDS.has(field))) {
    throw forbidden('You can only change the status, description and estimate of your tasks');
  }
  return changeProject(access, about('task.updated'), async (tx, notify) => {
    const current = await lockTask(tx, access);
    assertDateOrder(input, current);
    if (input.assigneeId !== current.assigneeId) {
      await ensureAssignable(tx, access, input.assigneeId);
    }
    const data = { ...input, startDate: toDate(input.startDate), dueDate: toDate(input.dueDate) };
    const status = input.status ?? current.status;
    if (status !== current.status || input.columnId) {
      data.columnId = await resolveColumn(tx, projectId, { status, columnId: input.columnId });
    } else {
      delete data.columnId;
    }
    if (status !== current.status) {
      await assertReady(tx, current, status);
      data.position = await findPosition(tx, { projectId, status, taskId });
      Object.assign(data, completionFor(status, userId, current));
    }
    const updated = await tx.task.update({
      where: { id: taskId },
      data,
      include: { column: columnName },
    });

    if (updated.assigneeId !== current.assigneeId) await notifyAssigned(notify, updated);
    await logStatusChange(tx, notify, access, current, updated);
    const fields = Object.keys(input).filter((field) => !['status', 'columnId'].includes(field));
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

export const moveTask = (access, { status, columnId, beforeId }) =>
  changeProject(access, about('task.moved'), async (tx, notify) => {
    const { userId, projectId, taskId } = access;
    const current = await lockTask(tx, access);
    await assertReady(tx, current, status);
    const position = await findPosition(tx, { projectId, status, taskId, beforeId });
    // Without a column, a task that keeps its status also keeps its column.
    const staysPut = !columnId && status === current.status;
    const updated = await tx.task.update({
      where: { id: taskId },
      data: {
        status,
        position,
        columnId: staysPut
          ? current.columnId
          : await resolveColumn(tx, projectId, { status, columnId }),
        ...completionFor(status, userId, current),
      },
      include: { column: columnName },
    });
    await logStatusChange(tx, notify, access, current, updated);
    return findSummary(tx, taskId);
  });

export const deleteTask = (access) =>
  changeProject(access, { type: 'task.deleted', taskId: access.taskId }, async (tx) => {
    const { userId, projectId, taskId, task } = access;
    await tx.task.delete({ where: { id: taskId } });
    await recordActivity(tx, {
      userId,
      projectId,
      action: 'task.deleted',
      metadata: { title: task.title },
    });
  });

const subtaskFields = { id: true, title: true, isCompleted: true };

const subtaskChanged = (access) =>
  publish(access, { type: 'subtask.changed', taskId: access.taskId });

export async function createSubtask(access, { title }) {
  const { taskId } = access;
  const subtask = await prisma.subtask.create({ data: { taskId, title }, select: subtaskFields });
  await subtaskChanged(access);
  return subtask;
}

async function assertSubtask(taskId, id) {
  const subtask = await prisma.subtask.findFirst({ where: { id, taskId } });
  if (!subtask) throw notFound('Subtask not found');
}

export async function updateSubtask(access, id, data) {
  await assertSubtask(access.taskId, id);
  const subtask = await prisma.subtask.update({ where: { id }, data, select: subtaskFields });
  await subtaskChanged(access);
  return subtask;
}

export async function deleteSubtask(access, id) {
  await assertSubtask(access.taskId, id);
  await prisma.subtask.delete({ where: { id } });
  await subtaskChanged(access);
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

export const createComment = (access, { content }) =>
  changeProject(access, { type: 'comment.created', taskId: access.taskId }, async (tx, notify) => {
    const { userId, projectId, taskId, task } = access;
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
    await notify({
      type: 'TASK_COMMENTED',
      userIds: [task.assigneeId],
      taskId,
      message: `commented on “${task.title}”`,
    });
    return comment;
  });

export async function deleteComment(access, id) {
  const { userId, taskId, canManage } = access;
  const comment = await prisma.comment.findFirst({ where: { id, taskId } });
  if (!comment) throw notFound('Comment not found');
  if (!canManage && comment.userId !== userId) {
    throw forbidden('You can only delete your own comments');
  }
  await prisma.comment.delete({ where: { id } });
  await publish(access, { type: 'comment.deleted', taskId });
}
