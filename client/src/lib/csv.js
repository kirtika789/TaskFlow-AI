import { PRIORITIES, sortTasks, TASK_STATUSES } from './work.js';

/** Spreadsheets run text that starts like this as a formula, so it is marked as plain text. */
const FORMULA_START = /^\s*[=+\-@\t\r]/;

function toCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const toCsv = (columns, rows) =>
  [columns, ...rows].map((row) => row.map(toCell).join(',')).join('\r\n');

/** "YYYY-MM-DD" on this computer, which spreadsheets recognise as a date. */
const toLocalDay = (value) => value && new Date(value).toLocaleDateString('en-CA');

/** Replaces characters that Windows does not allow in file names. */
const toFileName = (name) =>
  `${name.replace(/[\\/:*?"<>|\p{Cc}\s]+/gu, ' ').slice(0, 100)} ${toLocalDay(new Date())}.csv`;

export function downloadCsv(name, columns, rows) {
  // Excel needs the mark at the start to read Hindi and other non-English text correctly.
  const blob = new Blob(['\uFEFF', toCsv(columns, rows)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = toFileName(name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const TASK_COLUMNS = {
  Task: (task) => task.title,
  Project: (task) => task.project.name,
  Status: (task) => TASK_STATUSES[task.status].label,
  Priority: (task) => PRIORITIES[task.priority].label,
  Assignee: (task) => task.assignee?.name,
  'Start date': (task) => task.startDate,
  'Due date': (task) => task.dueDate,
  'Estimated hours': (task) => task.estimatedHours,
  'Subtasks done': (task) => task.subtaskDoneCount,
  Subtasks: (task) => task.subtaskCount,
  Created: (task) => toLocalDay(task.createdAt),
  Completed: (task) => toLocalDay(task.completedAt),
  'Depends on': (task) => task.dependsOn.map((other) => other.title).join('; '),
  Description: (task) => task.description,
};

export const downloadTasks = (name, tasks) =>
  downloadCsv(
    name,
    Object.keys(TASK_COLUMNS),
    tasks.map((task) => Object.values(TASK_COLUMNS).map((read) => read(task))),
  );

/** Column by column, each in the order shown on the board. */
export const inBoardOrder = (tasks) =>
  Object.keys(TASK_STATUSES).flatMap((status) =>
    sortTasks(
      tasks.filter((task) => task.status === status),
      'position',
    ),
  );
