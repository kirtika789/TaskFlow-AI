import { CalendarClock, ChevronDown, ChevronsUp, ChevronUp, Equal, Hourglass } from 'lucide-react';
import { formatDay } from '../../lib/format.js';
import { isOverdue, PRIORITIES, waitingFor } from '../../lib/work.js';

const priorityIcons = { LOW: ChevronDown, MEDIUM: Equal, HIGH: ChevronUp, URGENT: ChevronsUp };

export function PriorityBadge({ priority }) {
  const Icon = priorityIcons[priority];
  const { label, tone } = PRIORITIES[priority];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${tone}`}>
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

/** Pass the matching entry of PROJECT_STATUSES or TASK_STATUSES. */
export function StatusBadge({ status }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
      <span className={`size-2 rounded-full ${status.dot}`} aria-hidden="true" />
      {status.label}
    </span>
  );
}

export function DueDate({ item }) {
  if (!item.dueDate) return null;
  const overdue = isOverdue(item);
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs whitespace-nowrap ${
        overdue ? 'font-medium text-danger' : 'text-muted'
      }`}
    >
      <CalendarClock className="size-3.5" aria-hidden="true" />
      {overdue ? 'Overdue' : 'Due'} {formatDay(item.dueDate)}
    </span>
  );
}

/** Shown while a task depends on unfinished ones. */
export function WaitingBadge({ task }) {
  const titles = waitingFor(task).map((other) => other.title);
  if (titles.length === 0) return null;
  return (
    <span
      title={`Waiting for: ${titles.join(', ')}`}
      className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-warning"
    >
      <Hourglass className="size-3.5" aria-hidden="true" />
      Waiting
      <span className="sr-only">for {titles.join(', ')}</span>
    </span>
  );
}

export function ProgressBar({ project }) {
  const { progress, doneCount, taskCount } = project;
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-xs text-muted">
        <span>{taskCount === 0 ? 'No tasks yet' : `${doneCount} of ${taskCount} tasks done`}</span>
        <span className="font-medium text-ink tabular-nums">{progress}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={`Progress of ${project.name}`}
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full rounded-full bg-brand transition-[width]"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
