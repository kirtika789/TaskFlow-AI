import { useEffect, useRef, useState } from 'react';
import { localToday } from '../../lib/calendar.js';
import { formatDay, formatMonth, formatShortDay } from '../../lib/format.js';
import { layOut, ticksFor, zoomFor, ZOOMS } from '../../lib/timeline.js';
import { TASK_STATUSES } from '../../lib/work.js';
import Card from '../ui/Card.jsx';

const ROW = 44;
const HEADER = 36;
const BAR = 22;

const tickLabels = {
  day: (day) => (day.endsWith('-01') ? formatShortDay(day) : String(Number(day.slice(8)))),
  week: formatShortDay,
  month: (day) => formatMonth(day.slice(0, 7)),
};

function describeDates({ startDate, dueDate }) {
  if (startDate && dueDate) return `${formatDay(startDate)} to ${formatDay(dueDate)}`;
  return startDate ? `starts ${formatDay(startDate)}` : `due ${formatDay(dueDate)}`;
}

/** From the end of the first task to the start of the one that waits for it. */
function Arrow({ from, to, fromRow, toRow, late }) {
  const y1 = fromRow * ROW + ROW / 2;
  const y2 = toRow * ROW + ROW / 2;
  const bend =
    to - from >= 16 ? `H ${to - 8} V ${y2}` : `h 8 V ${(y1 + y2) / 2} H ${to - 8} V ${y2}`;
  return (
    <g className={late ? 'text-danger' : 'text-muted'} stroke="currentColor" fill="none">
      <path d={`M ${from} ${y1} ${bend} H ${to - 1}`} strokeWidth="1.5" />
      <path d={`M ${to - 6} ${y2 - 4} L ${to - 1} ${y2} L ${to - 6} ${y2 + 4}`} strokeWidth="1.5" />
    </g>
  );
}

/** A Gantt chart: one bar per dated task, and arrows between tasks that depend on each other. */
export default function Timeline({ tasks, onOpen }) {
  const today = localToday();
  const plan = layOut(tasks, today);
  const [chosen, setChosen] = useState(null);
  const scroller = useRef(null);
  const zoom = chosen ?? zoomFor(plan.length);
  const { width } = ZOOMS[zoom];
  const todayLeft = plan.today * width;
  const hasRows = plan.rows.length > 0;

  // Start with today in view, also after changing the scale.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = todayLeft - 80;
    // Only when the scale changes: live updates must not move the chart under the reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, hasRows]);

  const rowOf = new Map(plan.rows.map((row, index) => [row.task.id, { ...row, index }]));
  const arrows = plan.rows.flatMap((row, index) =>
    row.task.dependsOn
      .filter((other) => rowOf.has(other.id))
      .map((other) => {
        const first = rowOf.get(other.id);
        return {
          key: `${other.id}-${row.task.id}`,
          from: (first.end + 1) * width,
          to: row.start * width,
          fromRow: first.index,
          toRow: index,
          late: row.start <= first.end && row.task.status !== 'DONE',
        };
      }),
  );
  const ticks = ticksFor(zoom, plan);
  const chartWidth = plan.length * width;

  return (
    <>
      {hasRows ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
            <p className="text-sm text-muted">
              Arrows show what must be done first. A red arrow means the dates overlap.
            </p>
            <select
              aria-label="Timeline scale"
              value={zoom}
              onChange={(event) => setChosen(event.target.value)}
              className="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
            >
              {Object.entries(ZOOMS).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex">
            <ul
              className="w-32 shrink-0 border-r border-line sm:w-56"
              style={{ paddingTop: HEADER }}
            >
              {plan.rows.map(({ task }) => (
                <li key={task.id} className="flex items-center px-3" style={{ height: ROW }}>
                  <button
                    type="button"
                    title={task.title}
                    onClick={() => onOpen(task.id)}
                    className="truncate text-left text-sm hover:underline"
                  >
                    {task.title}
                  </button>
                </li>
              ))}
            </ul>
            <div
              ref={scroller}
              role="group"
              aria-label="Timeline"
              tabIndex={0}
              className="min-w-0 flex-1 overflow-x-auto focus-visible:-outline-offset-2"
            >
              <div
                className="relative"
                style={{ width: chartWidth, height: HEADER + plan.rows.length * ROW }}
              >
                {ticks.map(({ index, day }) => (
                  <div
                    key={day}
                    className="absolute inset-y-0 border-l border-line/60"
                    style={{ left: index * width }}
                  >
                    <span className="block pt-2.5 pl-1 text-[11px] whitespace-nowrap text-muted tabular-nums">
                      {tickLabels[zoom](day)}
                    </span>
                  </div>
                ))}
                <div
                  className="absolute bottom-0 border-l-2 border-brand"
                  style={{ left: todayLeft + width / 2 - 1, top: HEADER - 6 }}
                  title={`Today, ${formatDay(today)}`}
                />
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0"
                  style={{ top: HEADER }}
                  width={chartWidth}
                  height={plan.rows.length * ROW}
                >
                  {arrows.map(({ key, ...arrow }) => (
                    <Arrow key={key} {...arrow} />
                  ))}
                </svg>
                {plan.rows.map(({ task, start, end }, index) => {
                  const { label, dot } = TASK_STATUSES[task.status];
                  const text = `${task.title}, ${describeDates(task)}, ${label}`;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      data-bar={task.title}
                      aria-label={text}
                      title={text}
                      onClick={() => onOpen(task.id)}
                      className={`absolute rounded-md ${dot} hover:brightness-110`}
                      style={{
                        left: start * width + 1,
                        width: Math.max((end - start + 1) * width - 2, 6),
                        top: HEADER + index * ROW + (ROW - BAR) / 2,
                        height: BAR,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-muted">
            {Object.values(TASK_STATUSES).map(({ label, dot }) => (
              <li key={label} className="flex items-center gap-1.5">
                <span className={`size-2.5 rounded-sm ${dot}`} aria-hidden="true" />
                {label}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span className="h-3 border-l-2 border-brand" aria-hidden="true" />
              Today
            </li>
          </ul>
        </Card>
      ) : (
        <p className="py-12 text-center text-sm text-muted">
          No tasks to show. Give a task a start or due date to see it here.
        </p>
      )}
      {plan.hidden.length > 0 && (
        <section aria-labelledby="undated-heading" className="mt-6">
          <h2 id="undated-heading" className="mb-2 text-sm font-semibold">
            Not on the timeline
          </h2>
          <p className="mb-2 text-sm text-muted">
            These have no dates, or dates more than a year ago or two years ahead.
          </p>
          <ul className="flex flex-wrap gap-2">
            {plan.hidden.map((task) => (
              <li key={task.id} className="max-w-full">
                <button
                  type="button"
                  onClick={() => onOpen(task.id)}
                  className="max-w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-left text-sm break-words hover:border-brand/50"
                >
                  {task.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
