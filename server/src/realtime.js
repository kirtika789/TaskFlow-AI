import { createAdapter } from '@socket.io/redis-adapter';
import { Server } from 'socket.io';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { readSocketToken } from './lib/session.js';
import { parseId } from './lib/validate.js';
import { getProjectAccess } from './services/access.js';

const JOINS_PER_MINUTE = 60;

const userRoom = (userId) => `user:${userId}`;
const projectRoom = (projectId) => `project:${projectId}`;

/** Null until startRealtime runs. Every function below then does nothing, e.g. in API tests. */
let io = null;
let adapterClients = [];

/**
 * Shares events between server instances. The adapter never handles a failed publish, which
 * would crash the process while Redis is down, so failures are swallowed here: this instance's
 * own clients are still reached directly.
 */
function createRedisAdapter() {
  const pub = redis.duplicate({ lazyConnect: false });
  const sub = redis.duplicate({
    lazyConnect: false,
    enableOfflineQueue: true,
    maxRetriesPerRequest: null,
    commandTimeout: undefined,
  });
  for (const [client, methods] of [
    [pub, ['publish']],
    [sub, ['subscribe', 'psubscribe', 'unsubscribe', 'punsubscribe']],
  ]) {
    client.on('error', () => {}); // The main client already logs outages.
    for (const method of methods) {
      const original = client[method].bind(client);
      client[method] = (...args) => original(...args).catch(() => 0);
    }
  }
  adapterClients = [pub, sub];
  return createAdapter(pub, sub);
}

async function isCurrent({ userId, tokenVersion }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { tokenVersion: true },
  });
  return user?.tokenVersion === tokenVersion;
}

async function authenticate(socket, next) {
  try {
    const session = readSocketToken(socket.handshake.auth?.token);
    if (!session || !(await isCurrent(session))) return next(new Error('UNAUTHORIZED'));
    socket.data.session = session;
    next();
  } catch (error) {
    logger.error('Socket sign-in failed', error);
    next(new Error('UNAVAILABLE'));
  }
}

function leaveProjects(socket) {
  for (const room of socket.rooms) if (room.startsWith('project:')) socket.leave(room);
}

/** Checks again after joining, in case access was removed between the first check and the join. */
async function joinProject(socket, value) {
  const { userId } = socket.data.session;
  leaveProjects(socket);
  const projectId = parseId(value, 'Project not found');
  await getProjectAccess(projectId, userId);
  socket.join(projectRoom(projectId));
  try {
    await getProjectAccess(projectId, userId);
  } catch (error) {
    socket.leave(projectRoom(projectId));
    throw error;
  }
}

async function onConnection(socket) {
  let queue = Promise.resolve();
  let joins = 0;
  const reset = setInterval(() => (joins = 0), 60_000);
  socket.on('disconnect', () => clearInterval(reset));

  // One at a time, so quickly switching projects always ends in the last one requested.
  socket.on('project:join', (projectId, reply) => {
    const respond = typeof reply === 'function' ? reply : () => {};
    if (++joins > JOINS_PER_MINUTE) return respond({ ok: false, code: 'RATE_LIMITED' });
    queue = queue
      .then(() => joinProject(socket, projectId))
      .then(() => respond({ ok: true }))
      .catch((error) => {
        if (!error.status) logger.error('Joining a project room failed', error);
        respond({ ok: false, code: error.status ? error.code : 'UNAVAILABLE' });
      });
  });
  socket.on('project:leave', () => {
    queue = queue.then(() => leaveProjects(socket));
  });

  try {
    await socket.join(userRoom(socket.data.session.userId));
    // The password may have changed while the socket was signing in.
    if (!(await isCurrent(socket.data.session))) socket.disconnect(true);
  } catch (error) {
    logger.error('Socket setup failed', error);
    socket.disconnect(true);
  }
}

export function startRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN },
    maxHttpBufferSize: 10_000,
    serveClient: false,
    ...(redis && { adapter: createRedisAdapter() }),
  });
  io.use(authenticate);
  io.on('connection', onConnection);
  return io;
}

/** Also closes the HTTP server it is attached to. */
export async function stopRealtime() {
  await io?.close();
  io = null;
  for (const client of adapterClients) client.disconnect();
  adapterClients = [];
}

/** The tab that made the change already shows it, so its socket is left out. */
export function emitToProject(projectId, event, payload, exceptSocketId) {
  const target = io?.to(projectRoom(projectId));
  (exceptSocketId ? target?.except(exceptSocketId) : target)?.emit(event, payload);
}

export const emitToUser = (userId, event, payload) => io?.to(userRoom(userId)).emit(event, payload);

export function emitToUsers(userIds, event, payload, exceptSocketId) {
  if (userIds.length === 0) return;
  const target = io?.to(userIds.map(userRoom));
  (exceptSocketId ? target?.except(exceptSocketId) : target)?.emit(event, payload);
}

/**
 * The adapter evicts sockets by sending itself a Redis message, which is lost while Redis is
 * down. Acting locally first means removed people always leave this instance's rooms.
 */
function everywhere(room, action) {
  if (!io) return;
  action(io.local.in(room));
  action(io.in(room));
}

/** Sends the person's open pages back through the access check before they hear more. */
export function revokeProjects(userId, projectIds) {
  if (projectIds.length === 0) return;
  everywhere(userRoom(userId), (sockets) => sockets.socketsLeave(projectIds.map(projectRoom)));
  emitToUser(userId, 'access:changed', { projectIds });
}

export const closeProject = (projectId) =>
  everywhere(projectRoom(projectId), (sockets) => sockets.socketsLeave(projectRoom(projectId)));

export const disconnectUser = (userId) =>
  everywhere(userRoom(userId), (sockets) => sockets.disconnectSockets(true));
