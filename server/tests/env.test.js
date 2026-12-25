import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults and treats blank optional values as unset', () => {
    const env = parseEnv({ ...valid, REDIS_URL: '', GEMINI_API_KEY: '', GEMINI_MODEL: '' });
    expect(env.PORT).toBe(4000);
    expect(env.REDIS_URL).toBeUndefined();
    expect(env.GEMINI_API_KEY).toBeUndefined();
    expect(env.GEMINI_MODEL).toBe('gemini-3.8-flash');
  });

  it('splits and normalises allowed origins', () => {
    const env = parseEnv({ ...valid, CLIENT_ORIGIN: 'https://a.example/, https://b.example' });
    expect(env.CLIENT_ORIGIN).toEqual(['https://a.example', 'https://b.example']);
  });

  it.each([
    ['a missing database URL', { ...valid, DATABASE_URL: undefined }, /DATABASE_URL/],
    [
      'the placeholder password',
      { ...valid, DATABASE_URL: 'postgresql://u:YOUR_PASSWORD@localhost/db' },
      /YOUR_PASSWORD/,
    ],
    ['a short JWT secret', { ...valid, JWT_SECRET: 'short-secret' }, /JWT_SECRET/],
  ])('rejects %s', (_name, source, message) => {
    expect(() => parseEnv(source)).toThrow(message);
  });

  it('never prints secret values in errors', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: 'short-secret' })).not.toThrow(/short-secret/);
  });
});
