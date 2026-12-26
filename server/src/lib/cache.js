import { randomUUID } from 'node:crypto';
import { redis } from './redis.js';

const VALUE_SECONDS = 60;
/** Must outlive the values, so an expired version can never match an old value. */
const VERSION_SECONDS = 24 * 60 * 60;

const versionKey = (name, id) => `cache:${name}:${id}:version`;

/**
 * Loads a value per id, from Redis where possible. Values are stored under the version read
 * before loading, so a slow reader cannot put back data that has been invalidated meanwhile.
 * Without Redis everything is loaded.
 *
 * @param {(ids: string[]) => Promise<Map<string, unknown>>} load
 */
export async function cached(name, ids, load) {
  if (ids.length === 0) return new Map();
  if (redis?.status !== 'ready') return load(ids);

  let keys;
  let stored;
  try {
    const versions = await redis.mget(ids.map((id) => versionKey(name, id)));
    keys = new Map(ids.map((id, i) => [id, `cache:${name}:${id}:${versions[i] ?? 'none'}`]));
    stored = await redis.mget([...keys.values()]);
  } catch {
    return load(ids);
  }

  const found = new Map();
  ids.forEach((id, i) => stored[i] !== null && found.set(id, JSON.parse(stored[i])));
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length > 0) {
    const loaded = await load(missing);
    const pipeline = redis.pipeline();
    for (const [id, value] of loaded) {
      found.set(id, value);
      pipeline.set(keys.get(id), JSON.stringify(value), 'EX', VALUE_SECONDS);
    }
    await pipeline.exec().catch(() => {});
  }
  return found;
}

/** If Redis is unreachable the old value lasts at most VALUE_SECONDS. */
export async function invalidate(name, id) {
  if (redis?.status !== 'ready') return;
  await redis.set(versionKey(name, id), randomUUID(), 'EX', VERSION_SECONDS).catch(() => {});
}
