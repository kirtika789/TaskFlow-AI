import { z } from 'zod';
import { notFound } from './errors.js';

/** Parses the body; a ZodError becomes a 400 in the central error handler. */
export const parseBody = (schema, req) => schema.parse(req.body ?? {});

/** A malformed id cannot match a record, so it is reported exactly like a missing one. */
export function parseId(value, message) {
  const result = z.uuid().safeParse(value);
  if (!result.success) throw notFound(message);
  return result.data;
}

export const emailSchema = z
  .string({ error: 'Enter your email address' })
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254, 'That email address is too long'));

/** Blank becomes null, so clearing a field and never filling it in are stored alike. */
export const optionalText = (label, max) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .transform((value) => value || null)
    .nullish();

export const requiredText = (label, max) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);
