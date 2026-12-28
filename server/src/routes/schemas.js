import { z } from 'zod';
import { dateSchema } from '../lib/dates.js';
import { optionalText, requiredText } from '../lib/validate.js';

const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED'];
const TASK_STATUSES = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

const projectStatus = z.enum(PROJECT_STATUSES, 'Choose a valid status');
const taskStatus = z.enum(TASK_STATUSES, 'Choose a valid status');
const priority = z.enum(PRIORITIES, 'Choose a valid priority');

// Updates reuse these without defaults: a default would overwrite fields the caller left out.
const projectFields = z.object({
  name: requiredText('Project name', 150),
  description: optionalText('Description', 5000),
  status: projectStatus,
  priority,
  startDate: dateSchema,
  dueDate: dateSchema,
});
const taskFields = z.object({
  title: requiredText('Title', 200),
  description: optionalText('Description', 10_000),
  status: taskStatus,
  columnId: z.uuid('Choose a column').nullish(),
  priority,
  assigneeId: z.uuid('Choose a project member').nullish(),
  startDate: dateSchema,
  dueDate: dateSchema,
  estimatedHours: z
    .number('Enter a number of hours')
    .min(0, 'Hours cannot be negative')
    .max(9999, 'Hours must be 9999 or fewer')
    .nullish(),
});

const notEmpty = (value) => Object.keys(value).length > 0;

export const createProjectSchema = projectFields.extend({
  teamId: z.uuid('Choose a team'),
  status: projectStatus.default('PLANNING'),
  priority: priority.default('MEDIUM'),
});
export const updateProjectSchema = projectFields.partial().refine(notEmpty, 'Nothing to update');
export const projectQuerySchema = z.object({
  teamId: z.uuid().optional(),
  status: projectStatus.optional(),
});

const projectRole = z.enum(['LEAD', 'CONTRIBUTOR'], 'Choose a valid role');
export const addMemberSchema = z.object({
  userId: z.uuid('Choose a team member'),
  role: projectRole.default('CONTRIBUTOR'),
});
export const memberRoleSchema = z.object({ role: projectRole });

export const createTaskSchema = taskFields.extend({
  status: taskStatus.default('BACKLOG'),
  priority: priority.default('MEDIUM'),
});
export const updateTaskSchema = taskFields.partial().refine(notEmpty, 'Nothing to update');
export const moveTaskSchema = z.object({
  status: taskStatus,
  columnId: z.uuid('Choose a column').nullish(),
  beforeId: z.uuid().nullish(),
});

export const columnsSchema = z.object({
  columns: z
    .array(
      z.object({
        id: z.uuid().optional(),
        status: taskStatus,
        name: requiredText('Column name', 40),
      }),
    )
    .max(12, 'A board can have up to 12 columns')
    .refine(
      (columns) => columns.length === 0 || new Set(columns.map(({ status }) => status)).size === 5,
      'Every status needs at least one column',
    )
    .refine(
      (columns) => new Set(columns.map(({ name }) => name.toLowerCase())).size === columns.length,
      'Two columns have the same name',
    )
    .refine((columns) => {
      const ids = columns.flatMap(({ id }) => id ?? []);
      return new Set(ids).size === ids.length;
    }, 'A column is listed twice'),
});

const taskFilters = z.object({
  q: z.string().trim().max(200).optional(),
  status: taskStatus.optional(),
  priority: priority.optional(),
  sort: z.enum(['position', 'dueDate', 'createdAt']).default('position'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
const assigneeId = z.union([z.uuid(), z.literal('unassigned')]).optional();
export const projectTasksQuerySchema = taskFilters.extend({ assigneeId });
const pagedTaskFilters = taskFilters.extend({
  sort: z.enum(['dueDate', 'createdAt']).default('dueDate'),
  open: z.stringbool().default(false),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const myTasksQuerySchema = pagedTaskFilters;
export const searchTasksQuerySchema = pagedTaskFilters.extend({
  assigneeId,
  teamId: z.uuid('Choose a team').optional(),
  projectId: z.uuid('Choose a project').optional(),
  dueFrom: z.iso.date('Enter a valid date').optional(),
  dueTo: z.iso.date('Enter a valid date').optional(),
  noDueDate: z.stringbool().default(false),
});

export const dependencySchema = z.object({ dependsOnId: z.uuid('Choose a task') });

export const uploadQuerySchema = z.object({ name: requiredText('File name', 200) });

export const createSubtaskSchema = z.object({ title: requiredText('Subtask', 200) });
export const updateSubtaskSchema = z
  .object({ title: requiredText('Subtask', 200), isCompleted: z.boolean() })
  .partial()
  .refine(notEmpty, 'Nothing to update');

export const commentSchema = z.object({ content: requiredText('Comment', 5000) });
/** Cursor paging, newest first. Used by comments and activity. */
export const pageQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
