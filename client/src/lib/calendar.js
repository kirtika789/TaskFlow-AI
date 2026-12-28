const DAY_MS = 24 * 60 * 60_000;
const toDay = (date) => date.toISOString().slice(0, 10);

/** The person's own calendar date, as "YYYY-MM-DD". */
export function localToday() {
  const now = new Date();
  return toDay(new Date(now.getTime() - now.getTimezoneOffset() * 60_000));
}

export const addDays = (day, count) =>
  toDay(new Date(new Date(`${day}T00:00:00Z`).getTime() + count * DAY_MS));

export const isMonth = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '');

export function shiftMonth(month, offset) {
  const [year, number] = month.split('-').map(Number);
  return toDay(new Date(Date.UTC(year, number - 1 + offset, 1))).slice(0, 7);
}

/** Whole weeks from Monday to Sunday that cover the month. */
export function monthDays(month) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const last = new Date(`${shiftMonth(month, 1)}-01T00:00:00Z`).getTime() - DAY_MS;
  const start = first.getTime() - ((first.getUTCDay() + 6) % 7) * DAY_MS;
  const weeks = Math.ceil((last - start + DAY_MS) / (7 * DAY_MS));
  return Array.from({ length: weeks * 7 }, (_, i) => toDay(new Date(start + i * DAY_MS)));
}
