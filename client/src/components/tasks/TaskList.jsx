import { TASK_STATUSES } from '../../lib/work.js';
import Avatar from '../ui/Avatar.jsx';
import { DueDate, PriorityBadge, StatusBadge, WaitingBadge } from '../ui/Badges.jsx';
import Card from '../ui/Card.jsx';

/** `renderTitle` supplies the link or button that opens a task, `renderNote` an extra line. */
export default function TaskList({
  tasks,
  renderTitle,
  renderNote,
  showProject = false,
  showAssignee = !showProject,
}) {
  return (
    <Card as="ul" className="divide-y divide-line overflow-hidden">
      {tasks.map((task) => (
        <li
          key={task.id}
          className="relative flex flex-wrap items-center gap-x-5 gap-y-1.5 px-5 py-3.5 hover:bg-canvas"
        >
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-sm font-medium break-words">{renderTitle(task)}</p>
            {showProject && <p className="text-sm text-muted">{task.project.name}</p>}
            {renderNote?.(task) && <p className="text-xs text-muted">{renderNote(task)}</p>}
          </div>
          <WaitingBadge task={task} />
          <DueDate item={task} />
          <PriorityBadge priority={task.priority} />
          <StatusBadge status={TASK_STATUSES[task.status]} />
          {showAssignee &&
            (task.assignee ? (
              <span title={task.assignee.name}>
                <span className="sr-only">Assigned to {task.assignee.name}</span>
                <Avatar user={task.assignee} className="size-7 text-[11px]" />
              </span>
            ) : (
              <span className="text-xs text-muted">Unassigned</span>
            ))}
        </li>
      ))}
    </Card>
  );
}
