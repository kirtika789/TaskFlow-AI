import { TASK_STATUSES } from '../../lib/work.js';

const statuses = Object.keys(TASK_STATUSES);
const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };

/**
 * Left and right move one column, even into an empty one; up and down move one card.
 * Everything is read from the live drag context, because dnd-kit keeps using the function it
 * was given when the drag started.
 */
export function boardKeyboardCoordinates(event, { active, context }) {
  const step = STEPS[event.code];
  if (!step) return undefined;
  event.preventDefault();

  const { over, droppableContainers, droppableRects } = context;
  const currentId = over?.id ?? active;
  const sortable = droppableContainers.get(currentId)?.data.current?.sortable;
  const column = sortable?.containerId ?? currentId;

  const sideways = event.code === 'ArrowLeft' || event.code === 'ArrowRight';
  const target = sideways
    ? statuses[statuses.indexOf(column) + step]
    : sortable?.items[sortable.items.indexOf(currentId) + step];
  const rect = droppableRects.get(target);
  return rect && { x: rect.left, y: rect.top };
}
