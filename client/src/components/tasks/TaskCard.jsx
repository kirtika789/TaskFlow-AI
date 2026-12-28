import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ListChecks, MessageSquare, Paperclip } from 'lucide-react';
import Avatar from '../ui/Avatar.jsx';
import { DueDate, PriorityBadge, WaitingBadge } from '../ui/Badges.jsx';

export function TaskCardView({ task, onOpen, handle, className = '' }) {
  return (
    <article
      className={`rounded-lg border border-line bg-surface p-3 shadow-card transition-colors hover:border-brand/50 ${className}`}
    >
      <div className="flex items-start gap-1">
        <h3 className="min-w-0 flex-1 text-sm font-medium break-words">
          <button type="button" onClick={onOpen} className="w-full rounded text-left">
            {task.title}
          </button>
        </h3>
        {handle}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <PriorityBadge priority={task.priority} />
        <DueDate item={task} />
        <WaitingBadge task={task} />
      </div>
      <div className="mt-2 flex min-h-6 items-center empty:hidden gap-3 text-xs text-muted">
        {task.subtaskCount > 0 && (
          <span className="inline-flex items-center gap-1">
            <ListChecks className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Subtasks done:</span>
            {task.subtaskDoneCount}/{task.subtaskCount}
          </span>
        )}
        {task.commentCount > 0 && (
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Comments:</span>
            {task.commentCount}
          </span>
        )}
        {task.attachmentCount > 0 && (
          <span className="inline-flex items-center gap-1">
            <Paperclip className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Files:</span>
            {task.attachmentCount}
          </span>
        )}
        {task.assignee && (
          <span className="ml-auto" title={task.assignee.name}>
            <span className="sr-only">Assigned to {task.assignee.name}</span>
            <Avatar user={task.assignee} className="size-6 text-[10px]" />
          </span>
        )}
      </div>
    </article>
  );
}

/** Mouse and touch can drag from anywhere on the card. The keyboard uses the handle. */
export default function TaskCard({ task, movable, onOpen }) {
  const {
    attributes,
    listeners = {},
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: { draggable: !movable } });
  const { onKeyDown, ...pointerListeners } = listeners;

  return (
    <li
      ref={setNodeRef}
      data-task={task.title}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`touch-manipulation ${movable ? 'cursor-grab' : ''} ${isDragging ? 'opacity-40' : ''}`}
      {...pointerListeners}
    >
      <TaskCardView
        task={task}
        onOpen={onOpen}
        handle={
          movable && (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              onKeyDown={onKeyDown}
              aria-label={`Move ${task.title}`}
              className="-mt-1 -mr-1.5 grid size-7 shrink-0 cursor-grab place-items-center rounded text-muted hover:bg-canvas"
            >
              <GripVertical className="size-4" aria-hidden="true" />
            </button>
          )
        }
      />
    </li>
  );
}
