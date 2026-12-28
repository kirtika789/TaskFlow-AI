import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { isDatabaseReady, prisma } from './lib/prisma.js';
import { connectRedis, redis } from './lib/redis.js';
import { startRealtime, stopRealtime } from './realtime.js';
import { startDemoCleanup } from './services/demo.js';
import { startReminders } from './services/reminders.js';

await connectRedis();
if (await isDatabaseReady()) logger.info('PostgreSQL connected');
else logger.error('PostgreSQL is unreachable. Check DATABASE_URL in server/.env');

const server = createServer(createApp());
startRealtime(server);
let stopReminders = () => {};
let stopDemoCleanup = () => {};

server.on('error', (error) => {
  logger.error(
    error.code === 'EADDRINUSE' ? `Port ${env.PORT} is already in use` : 'Server failed to start',
    error.code === 'EADDRINUSE' ? undefined : error,
  );
  process.exit(1);
});

server.listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT}`);
  stopReminders = startReminders();
  stopDemoCleanup = startDemoCleanup();
});

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 10_000).unref();
  stopReminders();
  stopDemoCleanup();
  await stopRealtime();
  redis?.disconnect();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
