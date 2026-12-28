import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { localDate, toDate } from '../lib/dates.js';
import { DEMO_DOMAIN } from '../lib/demo.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { disconnectUser } from '../realtime.js';

const DAY_MS = 24 * 60 * 60_000;
const CLEANUP_EVERY_MS = 60 * 60_000;
/** Any fixed number. Two first visitors at once must not build two demos. */
const DEMO_LOCK = 7_301_946;
const POSITION_GAP = 1024;

/**
 * Days count from today. `done` is how many days ago the task was finished, `after` the tasks it
 * depends on.
 */
const PROJECTS = [
  {
    name: 'Online store launch',
    description: 'Open a small web shop for handmade gifts.',
    status: 'ACTIVE',
    priority: 'HIGH',
    start: -45,
    due: 24,
    tasks: [
      { key: 'research', title: 'Research competitors', who: 'maya', hours: 6, done: 38 },
      { key: 'brand', title: 'Choose brand colours and logo', who: 'maya', hours: 10, done: 30 },
      { key: 'schema', title: 'Design the database', who: 'guest', hours: 8, done: 23 },
      {
        key: 'login',
        title: 'Build sign-up and login',
        who: 'ben',
        hours: 14,
        done: 16,
        after: ['schema'],
      },
      { key: 'list', title: 'Product listing page', who: 'ben', hours: 12, done: 9 },
      { key: 'photos', title: 'Take product photos', who: 'leo', hours: 8, done: 4 },
      { key: 'search', title: 'Product search and filters', who: 'guest', hours: 9, done: 2 },
      {
        key: 'cart',
        title: 'Shopping cart',
        description: 'Add, remove and change quantities. The cart stays after a reload.',
        who: 'guest',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
        hours: 14,
        start: -3,
        due: 1,
        subtasks: [
          ['Add to cart button', true],
          ['Change quantity', true],
          ['Remember the cart', false],
        ],
        comments: [
          ['ben', 'The product page is ready, so you can link the button now.'],
          ['guest', 'Thanks! Quantities work. Saving the cart is next.'],
        ],
      },
      {
        key: 'delivery',
        title: 'Delivery cost rules',
        who: 'maya',
        status: 'IN_REVIEW',
        priority: 'HIGH',
        hours: 5,
        start: -6,
        due: -1,
        comments: [['maya', 'Please check the prices for orders outside the city.']],
      },
      {
        key: 'payment',
        title: 'Connect online payments',
        who: 'ben',
        priority: 'URGENT',
        hours: 28,
        start: 2,
        due: 6,
        after: ['cart'],
      },
      { key: 'terms', title: 'Write returns policy', who: 'leo', hours: 3, due: 4 },
      { key: 'texts', title: 'Product descriptions', who: 'ben', hours: 16, start: 0, due: 5 },
      {
        key: 'test',
        title: 'Test the whole order process',
        who: 'guest',
        priority: 'HIGH',
        hours: 10,
        start: 8,
        due: 13,
        after: ['payment', 'delivery'],
      },
      {
        key: 'launch',
        title: 'Launch the store',
        priority: 'HIGH',
        status: 'BACKLOG',
        start: 20,
        due: 24,
        after: ['test'],
      },
      { key: 'gift', title: 'Gift wrapping option', status: 'BACKLOG', priority: 'LOW', hours: 6 },
    ],
  },
  {
    name: 'Customer survey',
    description: 'Find out what customers would like to buy next.',
    status: 'PLANNING',
    priority: 'MEDIUM',
    start: -4,
    due: 35,
    tasks: [
      { key: 'goals', title: 'Agree on survey goals', who: 'maya', hours: 2, done: 1 },
      {
        key: 'questions',
        title: 'Write ten questions',
        who: 'guest',
        hours: 4,
        due: 3,
        after: ['goals'],
      },
      { key: 'tool', title: 'Compare survey tools', who: 'leo', priority: 'LOW', hours: 3, due: 9 },
      { key: 'send', title: 'Send the survey', status: 'BACKLOG', due: 18, after: ['questions'] },
    ],
  },
];

const PEOPLE = {
  guest: { name: 'Guest', avatar: 'teal', role: 'OWNER', projectRole: 'LEAD' },
  maya: { name: 'Maya Iyer', avatar: 'violet', role: 'MANAGER', projectRole: 'CONTRIBUTOR' },
  ben: { name: 'Ben Carter', avatar: 'sky', role: 'MEMBER', projectRole: 'CONTRIBUTOR' },
  leo: { name: 'Leo Fernandes', avatar: 'amber', role: 'MEMBER', projectRole: 'CONTRIBUTOR' },
};

/** Builds every row in memory first, so the whole demo is saved with a few queries. */
function buildDemo(timeZone) {
  const now = Date.now();
  const today = toDate(localDate(new Date(now), timeZone)).getTime();
  const day = (offset) => (offset === undefined ? null : new Date(today + offset * DAY_MS));
  const ago = (days) => new Date(now - days * DAY_MS);
  const demoId = randomUUID();
  const ids = Object.fromEntries(Object.keys(PEOPLE).map((key) => [key, randomUUID()]));
  const personId = (key) => (key ? ids[key] : null);

  const rows = {
    users: Object.entries(PEOPLE).map(([key, { name, avatar }]) => ({
      id: ids[key],
      name,
      avatar,
      email: `${key}-${demoId}${DEMO_DOMAIN}`,
      // Not a bcrypt hash, so no password ever matches.
      passwordHash: '!',
      timeZone,
    })),
    projects: [],
    projectMembers: [],
    tasks: [],
    subtasks: [],
    dependencies: [],
    comments: [],
    activity: [],
    notifications: [],
  };
  const teamId = randomUUID();

  for (const { tasks, start, due, ...details } of PROJECTS) {
    const projectId = randomUUID();
    const createdAt = ago(-start);
    rows.projects.push({
      ...details,
      id: projectId,
      teamId,
      startDate: day(start),
      dueDate: day(due),
      createdBy: ids.guest,
      createdAt,
    });
    for (const [key, { projectRole }] of Object.entries(PEOPLE)) {
      rows.projectMembers.push({ projectId, userId: ids[key], role: projectRole });
    }
    rows.activity.push({ projectId, userId: ids.guest, action: 'project.created', createdAt });

    const taskIds = new Map(tasks.map(({ key }) => [key, randomUUID()]));
    for (const [index, task] of tasks.entries()) {
      const taskId = taskIds.get(task.key);
      const finished = task.done !== undefined;
      const completedAt = finished ? ago(task.done) : null;
      const status = finished ? 'DONE' : (task.status ?? 'TODO');
      rows.tasks.push({
        id: taskId,
        projectId,
        title: task.title,
        description: task.description,
        status,
        priority: task.priority ?? 'MEDIUM',
        assigneeId: personId(task.who),
        createdBy: ids.guest,
        startDate: day(finished ? -task.done - 5 : task.start),
        dueDate: day(finished ? -task.done : task.due),
        estimatedHours: task.hours,
        position: (index + 1) * POSITION_GAP,
        completedAt,
        completedBy: finished ? personId(task.who) : null,
        createdAt: finished ? new Date(completedAt.getTime() - 6 * DAY_MS) : ago(3),
      });
      for (const [title, isCompleted] of task.subtasks ?? []) {
        rows.subtasks.push({ taskId, title, isCompleted });
      }
      for (const other of task.after ?? []) {
        rows.dependencies.push({ taskId, dependsOnId: taskIds.get(other) });
      }
      for (const [i, [who, content]] of (task.comments ?? []).entries()) {
        const at = new Date(now - (task.comments.length - i) * 60 * 60_000);
        rows.comments.push({ taskId, userId: ids[who], content, createdAt: at });
        rows.activity.push({
          projectId,
          taskId,
          userId: ids[who],
          action: 'comment.created',
          metadata: { title: task.title },
          createdAt: at,
        });
        if (who !== 'guest' && task.who === 'guest') {
          rows.notifications.push({
            userId: ids.guest,
            type: 'TASK_COMMENTED',
            message: `${PEOPLE[who].name} commented on “${task.title}”`,
            relatedTaskId: taskId,
            relatedProjectId: projectId,
            createdAt: at,
          });
        }
      }
      if (finished) {
        rows.activity.push({
          projectId,
          taskId,
          userId: personId(task.who),
          action: 'task.moved',
          metadata: { title: task.title, from: 'IN_PROGRESS', to: 'DONE' },
          createdAt: completedAt,
        });
      }
    }
  }
  return { ids, teamId, rows };
}

/**
 * Returns the one guest account that all visitors share. It is built again only when someone
 * opens the demo and the last one is more than a day old, so its dates stay close to today.
 */
export function openDemo() {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${DEMO_LOCK})`;
      const current = await tx.user.findFirst({
        where: {
          email: { startsWith: 'guest-', endsWith: DEMO_DOMAIN },
          createdAt: { gte: new Date(Date.now() - DAY_MS) },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (current) return current;

      const { ids, teamId, rows } = buildDemo(env.APP_TIMEZONE);
      await tx.user.createMany({ data: rows.users });
      await tx.team.create({
        data: {
          id: teamId,
          name: 'Demo team',
          description: 'Sample data, shared by everyone who tries the demo.',
          ownerId: ids.guest,
          members: {
            create: Object.entries(PEOPLE).map(([key, { role }]) => ({ userId: ids[key], role })),
          },
        },
      });
      await tx.project.createMany({ data: rows.projects });
      await tx.projectMember.createMany({ data: rows.projectMembers });
      await tx.task.createMany({ data: rows.tasks });
      await tx.subtask.createMany({ data: rows.subtasks });
      await tx.taskDependency.createMany({ data: rows.dependencies });
      await tx.comment.createMany({ data: rows.comments });
      await tx.activityLog.createMany({ data: rows.activity });
      await tx.notification.createMany({ data: rows.notifications });
      return tx.user.findUniqueOrThrow({ where: { id: ids.guest } });
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

/** Deletes demo accounts older than a day, with their teams. Never touches other accounts. */
export async function deleteExpiredDemos(now = new Date()) {
  const users = await prisma.user.findMany({
    where: {
      email: { endsWith: DEMO_DOMAIN },
      createdAt: { lt: new Date(now.getTime() - DAY_MS) },
    },
    select: { id: true },
  });
  if (users.length === 0) return 0;
  const ids = users.map(({ id }) => id);
  await prisma.$transaction([
    prisma.team.deleteMany({ where: { ownerId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  for (const id of ids) disconnectUser(id);
  return ids.length;
}

/** Runs now, which catches up after the server was asleep, then every hour. */
export function startDemoCleanup() {
  const run = () =>
    deleteExpiredDemos().then(
      (count) => count > 0 && logger.info(`Deleted ${count} expired demo account(s)`),
      (error) => logger.error('Deleting expired demos failed and will be retried', error),
    );
  run();
  const timer = setInterval(run, CLEANUP_EVERY_MS);
  return () => clearInterval(timer);
}
