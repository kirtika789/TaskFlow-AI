import { z } from 'zod';
import { env } from '../config/env.js';
import { invalidField } from './errors.js';

/** Calendar dates travel as "YYYY-MM-DD", so time zones cannot shift a deadline. */
export const dateSchema = z.iso.date('Enter a valid date').nullish();

export const toDate = (value) => (value ? new Date(`${value}T00:00:00Z`) : value);
export const fromDate = (value) => (value ? value.toISOString().slice(0, 10) : null);

/** Today's calendar date where the team works, as "YYYY-MM-DD". */
export const localDate = (now, timeZone = env.APP_TIMEZONE) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(now);

const readable = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
/** For messages, e.g. "31 Jan 2030". Takes a "YYYY-MM-DD" value. */
export const formatDay = (value) => readable.format(toDate(value));

/** Checks the values as they will be stored, so changing one date is compared to the other. */
export function assertDateOrder(input, current = {}) {
  const start = input.startDate === undefined ? fromDate(current.startDate) : input.startDate;
  const due = input.dueDate === undefined ? fromDate(current.dueDate) : input.dueDate;
  if (start && due && due < start) {
    throw invalidField('dueDate', 'The due date cannot be before the start date');
  }
}
