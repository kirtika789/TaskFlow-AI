import 'dotenv/config';
import { z } from 'zod';

const blankToUndefined = (value) => (value === '' ? undefined : value);

function isTimeZone(timeZone) {
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone }));
  } catch {
    return false;
  }
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim().replace(/\/$/, ''))
        .filter(Boolean),
    ),
  /** How many proxies stand in front of the server in production. Decides req.ip. */
  TRUST_PROXY_HOPS: z.preprocess(
    blankToUndefined,
    z.coerce.number().int().min(0).max(5).default(1),
  ),
  DATABASE_URL: z
    .string({ error: 'is required' })
    .regex(/^postgres(ql)?:\/\//, 'must be a postgresql:// URL')
    .refine((value) => !value.includes('YOUR_PASSWORD'), 'still contains YOUR_PASSWORD'),
  REDIS_URL: z.preprocess(
    blankToUndefined,
    z
      .string()
      .regex(/^rediss?:\/\//, 'must be a redis:// or rediss:// URL')
      .optional(),
  ),
  JWT_SECRET: z.string({ error: 'is required' }).min(32, 'must be at least 32 characters'),
  /** Decides when "today" starts for deadline reminders. */
  APP_TIMEZONE: z.preprocess(
    blankToUndefined,
    z.string().default('Asia/Kolkata').refine(isTimeZone, 'must be a time zone like Asia/Kolkata'),
  ),
  GEMINI_API_KEY: z.preprocess(blankToUndefined, z.string().optional()),
  GEMINI_MODEL: z.preprocess(blankToUndefined, z.string().default('gemini-3.8-flash')),
  GEMINI_FALLBACK_MODEL: z.preprocess(blankToUndefined, z.string().default('gemini-3.6-flash')),
});

/** Validates configuration. Error messages name the variable but never print its value. */
export function parseEnv(source) {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration (see server/.env.example):\n${details}`);
  }
  return Object.freeze(result.data);
}

export const env = parseEnv(process.env);
