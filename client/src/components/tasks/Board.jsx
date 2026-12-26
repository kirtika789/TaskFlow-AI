import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { sortTasks, TASK_STATUSES } from '../../lib/work.js';
import { boardKeyboardCoordinates } from './boardKeyboard.js';
import TaskCard, { TaskCardView } from './TaskCard.jsx';

const statuses = Object.keys(TASK_STATUSES);

function Column({ status, tasks, canCreate, canMove, onOpen, onCreate }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const { label, dot } = TASK_STATUSES[status];
  return (
    <section
      aria-labelledby={`column-${status}`}
      className="flex w-[17rem] shrink-0 snap-start flex-col rounded-xl bg-line/45 xl:w-auto xl:min-w-0 xl:flex-1"
    >
      <header className="flex h-12 items-center gap-2 px-3">
        <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
        <h2 id={`column-${status}`} className="text-sm font-semibold">
          {label}
        </h2>
        <span className="text-sm text-muted tabular-nums">{tasks.length}</span>
        {canCreate && (
          <button
            type="button"
            onClick={() => onCreate(status)}
            aria-label={`Add task to ${label}`}
            className="ml-auto grid size-8 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        )}
      </header>
      <SortableContext
        id={status}
        items={tasks.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul
          ref={setNodeRef}
          data-column={status}
          className={`min-h-32 flex-1 space-y-2 rounded-b-xl p-2 pt-0 ${isOver ? 'bg-brand-soft/70' : ''}`}
        >
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              movable={canMove(task)}
              onOpen={() => onOpen(task.id)}
            />
          ))}
        </ul>
      </SortableContext>
    </section>
  );
}

const group = (tasks) => {
  const ordered = sortTasks(tasks, 'position');
  return Object.fromEntries(
    statuses.map((status) => [
      status,
      ordered.filter((task) => task.status === status).map((task) => task.id),
    ]),
  );
};

export default function Board({ tasks, canCreate, canMove, onOpen, onCreate, onMove }) {
  const byId = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const saved = useMemo(() => group(tasks), [tasks]);
  // While dragging, cards are arranged here. Saved data changes only when a card is dropped.
  const [draft, setDraft] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const columns = draft ?? saved;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeyboardCoordinates }),
  );

  const columnOf = (id) =>
    statuses.includes(id) ? id : statuses.find((status) => columns[status].includes(id));

  /** Finds the column under the pointer (or the card, for the keyboard), then its nearest card. */
  const detectCollision = (args) => {
    const { left, width } = args.collisionRect;
    const center = left + width / 2;
    const isUnderCard = ({ id }) => {
      const rect = statuses.includes(id) && args.droppableRects.get(id);
      return rect && center >= rect.left && center <= rect.right;
    };
    const column = args.pointerCoordinates
      ? pointerWithin(args).find(({ id }) => statuses.includes(id))
      : args.droppableContainers.find(isUnderCard);
    if (!column) return closestCorners(args);
    const cards = args.droppableContainers.filter(({ id }) => columns[column.id].includes(id));
    return cards.length > 0
      ? closestCorners({ ...args, droppableContainers: cards })
      : [{ id: column.id }];
  };

  const handleDragOver = ({ active, over }) => {
    const from = columnOf(active.id);
    const to = over && columnOf(over.id);
    if (!from || !to || from === to) return;
    const target = columns[to];
    const overIndex = target.indexOf(over.id);
    const dragged = active.rect.current.translated;
    const below = dragged && dragged.top > over.rect.top + over.rect.height / 2;
    const index = overIndex === -1 ? target.length : overIndex + (below ? 1 : 0);
    setDraft({
      ...columns,
      [from]: columns[from].filter((id) => id !== active.id),
      [to]: target.toSpliced(index, 0, active.id),
    });
  };

  const reset = () => {
    setDraft(null);
    setActiveId(null);
  };

  const handleDragEnd = ({ active, over }) => {
    const status = over && columnOf(over.id);
    reset();
    // A teammate may have deleted the card while it was being dragged.
    if (!status || !byId.has(active.id)) return;
    const current = columns[status];
    const from = current.indexOf(active.id);
    const to = current.includes(over.id) ? current.indexOf(over.id) : current.length - 1;
    const ids = arrayMove(current, from, to);
    const index = ids.indexOf(active.id);
    if (byId.get(active.id).status === status && saved[status].indexOf(active.id) === index) return;
    onMove(active.id, status, ids[index - 1], ids[index + 1]);
  };

  const title = (id) => byId.get(id)?.title ?? 'task';
  const place = (over) => (over ? TASK_STATUSES[columnOf(over.id)]?.label : null);
  const announcements = {
    onDragStart: ({ active }) => `Picked up ${title(active.id)}.`,
    onDragOver: ({ active, over }) =>
      place(over) ? `${title(active.id)} is over ${place(over)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      place(over) ? `${title(active.id)} was dropped in ${place(over)}.` : 'Move cancelled.',
    onDragCancel: ({ active }) => `Move cancelled. ${title(active.id)} was not moved.`,
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detectCollision}
      accessibility={{ announcements }}
      onDragStart={({ active }) => {
        setActiveId(active.id);
        setDraft(saved);
      }}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={reset}
    >
      <div className="relative -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0">
        {statuses.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={columns[status].map((id) => byId.get(id)).filter(Boolean)}
            canCreate={canCreate}
            canMove={canMove}
            onOpen={onOpen}
            onCreate={onCreate}
          />
        ))}
      </div>
      <DragOverlay>
        {activeId && byId.has(activeId) && (
          <TaskCardView task={byId.get(activeId)} className="rotate-1 cursor-grabbing shadow-lg" />
        )}
      </DragOverlay>
    </DndContext>
  );
}
