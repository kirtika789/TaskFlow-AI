const DAY_MS = 24 * 60 * 60_000;
const DAYS_BEFORE = 365;
const DAYS_AFTER = 730;

/** Width of a day in pixels, and how often a date is written above the chart. */
export const ZOOMS = {
  day: { label: 'Days', width: 32 },
  week: { label: 'Weeks', width: 14 },
  month: { label: 'Months', width: 4 },
};

const toNumber = (day) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const toDay = (number) => new Date(number * DAY_MS).toISOString().slice(0, 10);

/** With only one date, a task takes up that single day. */
const spanOf = ({ startDate, dueDate }) => [
  toNumber(startDate ?? dueDate),
  toNumber(dueDate ?? startDate),
];

/**
 * Places dated tasks on a line of days. Days are counted from `first`. Dates more than a year ago
 * or two years ahead are left out, so one mistyped year cannot stretch the chart endlessly.
 */
export function layOut(tasks, today) {
  const now = toNumber(today);
  const rows = [];
  const hidden = [];
  for (const task of tasks) {
    const [start, end] = task.startDate || task.dueDate ? spanOf(task) : [];
    const fits = start !== undefined && end >= now - DAYS_BEFORE && start <= now + DAYS_AFTER;
    if (fits) {
      rows.push({
        task,
        start: Math.max(start, now - DAYS_BEFORE),
        end: Math.min(end, now + DAYS_AFTER),
      });
    } else {
      hidden.push(task);
    }
  }
  rows.sort((a, b) => a.start - b.start || a.end - b.end);
  const first = Math.min(now, ...rows.map((row) => row.start)) - 3;
  const last = Math.max(now, ...rows.map((row) => row.end)) + 7;
  return {
    rows: rows.map((row) => ({ ...row, start: row.start - first, end: row.end - first })),
    hidden,
    today: now - first,
    length: last - first + 1,
    dayAt: (index) => toDay(first + index),
  };
}

export const zoomFor = (length) => (length <= 45 ? 'day' : length <= 180 ? 'week' : 'month');

/** Where dates are written: every day, every Monday, or the first of every month. */
export function ticksFor(zoom, { length, dayAt }) {
  const all = Array.from({ length }, (_, index) => ({ index, day: dayAt(index) }));
  if (zoom === 'day') return all;
  if (zoom === 'month') return all.filter(({ day }) => day.endsWith('-01'));
  return all.filter(({ day }) => new Date(day).getUTCDay() === 1);
}
