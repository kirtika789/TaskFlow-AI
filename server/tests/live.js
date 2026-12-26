import { once } from 'node:events';
import { createServer } from 'node:http';
import { io as connect } from 'socket.io-client';
import { startRealtime, stopRealtime } from '../src/realtime.js';
import { app } from './helpers.js';

/** Runs the real server on a free port, so tests use real sockets. */
export function createLiveServer() {
  let url;
  const sockets = [];

  const open = (token) => {
    const socket = connect(url, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    sockets.push(socket);
    socket.events = [];
    socket.onAny((name, payload) => socket.events.push({ name, ...payload }));
    return socket;
  };

  return {
    async start() {
      const server = createServer(app);
      startRealtime(server);
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      url = `http://127.0.0.1:${server.address().port}`;
    },
    async stop() {
      for (const socket of sockets) socket.disconnect();
      await stopRealtime();
    },
    open,
    /** Signs a person in to live updates, optionally watching a project. */
    async connect(agent, projectId) {
      const socket = open((await agent.get('/api/auth/socket-token')).body.data.token);
      await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      if (projectId) {
        const reply = await join(socket, projectId);
        if (!reply.ok) throw new Error(`join refused: ${reply.code}`);
      }
      return socket;
    },
  };
}

export const join = (socket, projectId) =>
  socket.timeout(5000).emitWithAck('project:join', projectId);

export async function waitFor(check, what = 'condition') {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

export const received = (socket, name, match = {}) =>
  waitFor(
    () =>
      socket.events.find(
        (event) =>
          event.name === name &&
          Object.entries(match).every(([key, value]) => event[key] === value),
      ),
    `${name} ${JSON.stringify(match)}`,
  );

/** Long enough for an event to have arrived, for checking that none did. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 250));
