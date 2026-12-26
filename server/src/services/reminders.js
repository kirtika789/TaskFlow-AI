import { env } from '../config/env.js';
import { formatDay, fromDate, toDate } from '../lib/dates.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { deliver } from './notifications.js';

const EVERY_MS = 15 * 60_000;
const BATCH = 500;

/** Today's calendar date where the team works, as "YYYY-MM-DD". */
export const localDate = (now, timeZone = env.APP_TIMEZONE) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(now);

function describe(task, today) {
  const due = fromDate(task.dueDate);
  const title = `“${task.title}”`;
  if (due < today)
    return ['TASK_OVERDUE', 'overdue', `${title} is overdue. It was due ${formatDay(due)}.`];
  return ['TASK_DUE_SOON', 'due-soon', `${title} is due ${due === today ? 'today' : 'tomorrow'}`];
}

/**
 * Reminds assignees about unfinished tasks due by tomorrow. Safe to run at any time, repeatedly,
 * or on several servers: the unique dedupeKey allows one reminder of each kind per person, task
 * and due date. A missed run is caught up by the next one.
 */
export async function sendReminders({ now = new Date(), where = {} } = {}) {
  const today = localDate(now);
  const tomorrow = new Date(toDate(today).getTime() + 24 * 60 * 60_000);
  let sent = 0;
  let cursor;
  for (;;) {
    const tasks = await prisma.task.findMany({
      where: {
        AND: [where],
        status: { not: 'DONE' },
        assigneeId: { not: null },
        dueDate: { lte: tomorrow },
        project: { status: { not: 'COMPLETED' } },
      },
      select: { id: true, title: true, dueDate: true, assigneeId: true, projectId: true },
      orderBy: { id: 'asc' },
      take: BATCH,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    if (tasks.length === 0) return sent;
    const created = await prisma.notification.createManyAndReturn({
      data: tasks.map((task) => {
        const [type, key, message] = describe(task, today);
        return {
          userId: task.assigneeId,
          type,
          message,
          relatedTaskId: task.id,
          relatedProjectId: task.projectId,
          dedupeKey: `${key}:${task.id}:${fromDate(task.dueDate)}:${task.assigneeId}`,
        };
      }),
      skipDuplicates: true,
      omit: { dedupeKey: true },
    });
    deliver(created);
    sent += created.length;
    if (tasks.length < BATCH) return sent;
    cursor = tasks.at(-1).id;
  }
}

/** Runs now, which catches up after the server was off or asleep, then every 15 minutes. */
export function startReminders() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const sent = await sendReminders();
      if (sent > 0) logger.info(`Sent ${sent} deadline reminder(s)`);
    } catch (error) {
      logger.error('Deadline reminders failed and will be retried', error);
    } finally {
      running = false;
    }
  };
  run();
  const timer = setInterval(run, EVERY_MS);
  return () => clearInterval(timer);
}
