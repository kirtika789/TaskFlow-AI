import { localToday } from './calendar.js';

/** Labels and colours shared by every project and task view. */
export const PROJECT_STATUSES = {
  PLANNING: { label: 'Planning', dot: 'bg-dot-planned' },
  ACTIVE: { label: 'Active', dot: 'bg-brand' },
  ON_HOLD: { label: 'On hold', dot: 'bg-dot-doing' },
  COMPLETED: { label: 'Completed', dot: 'bg-success' },
};

export const TASK_STATUSES = {
  BACKLOG: { label: 'Backlog', dot: 'bg-dot-idle' },
  TODO: { label: 'To do', dot: 'bg-dot-planned' },
  IN_PROGRESS: { label: 'In progress', dot: 'bg-dot-doing' },
  IN_REVIEW: { label: 'In review', dot: 'bg-dot-review' },
  DONE: { label: 'Done', dot: 'bg-success' },
};

/** The project's own columns, or the standard ones, which use the status as their id. */
export const boardColumns = ({ columns }) =>
  columns.length > 0
    ? columns
    : Object.entries(TASK_STATUSES).map(([status, { label }]) => ({
        id: status,
        name: label,
        status,
      }));

/** The id of the column a task is shown in. */
export const columnOf = (columns, { status, columnId }) =>
  (
    columns.find((column) => column.id === columnId) ??
    columns.find((column) => column.status === status)
  ).id;

/** What the API needs to put a task in this column. */
export function columnInput(columns, id) {
  const { status } = columns.find((column) => column.id === id);
  return { status, columnId: id === status ? undefined : id };
}

/** Colour of the status, with the name of the project's own column if it has one. */
export const statusOf = ({ status, column }) => ({
  ...TASK_STATUSES[status],
  ...(column && { label: column.name }),
});

export const PRIORITIES = {
  LOW: { label: 'Low', tone: 'text-muted' },
  MEDIUM: { label: 'Medium', tone: 'text-info' },
  HIGH: { label: 'High', tone: 'text-warning' },
  URGENT: { label: 'Urgent', tone: 'text-danger' },
};

export const NO_FILTERS = { q: '', status: '', priority: '', assigneeId: '' };

export const textMatches = ({ title, description }, q) =>
  `${title}\n${description ?? ''}`.toLowerCase().includes(q.trim().toLowerCase());

export function matchesFilters(task, { q, status, priority, assigneeId }) {
  return (
    textMatches(task, q) &&
    (!status || task.status === status) &&
    (!priority || task.priority === priority) &&
    (!assigneeId || (task.assigneeId ?? 'unassigned') === assigneeId)
  );
}

const comparers = {
  position: (a, b) => a.position - b.position,
  // Tasks without a deadline go last.
  dueDate: (a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
};
export const sortTasks = (tasks, sort) => [...tasks].sort(comparers[sort]);

export function isOverdue({ dueDate, status }) {
  if (!dueDate || status === 'DONE' || status === 'COMPLETED') return false;
  return dueDate < localToday();
}

/** Unfinished tasks that must be done before this one. Empty once the task itself is done. */
export const waitingFor = ({ status, dependsOn }) =>
  status === 'DONE' ? [] : dependsOn.filter((other) => other.status !== 'DONE');

/** Form inputs hold strings; the API expects null for "not set" and a number for hours. */
export function toPayload(values) {
  const payload = { ...values };
  for (const name of ['startDate', 'dueDate', 'assigneeId', 'estimatedHours']) {
    if (payload[name] === '') payload[name] = null;
  }
  if (payload.estimatedHours) payload.estimatedHours = Number(payload.estimatedHours);
  return payload;
}
