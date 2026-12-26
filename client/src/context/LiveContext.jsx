import { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { setSocketId } from '../api/client.js';
import { fetchNotifications, fetchSocketToken } from '../api/notifications.js';
import { useAsync } from '../hooks/useAsync.js';
import { LiveContext } from '../hooks/useLive.js';

const RETRY_MS = 5_000;
const fetchRecent = () => fetchNotifications({ pageSize: 6 });

/** Every connection gets a fresh token, because each one expires after a minute. */
const createSocket = () =>
  io(import.meta.env.VITE_SOCKET_URL || undefined, {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    auth: (send) =>
      fetchSocketToken()
        .then((token) => send({ token }))
        .catch(() => send({})),
  });

/** The live connection and recent notifications of the signed-in person. */
export default function LiveProvider({ children }) {
  const [socket] = useState(createSocket);
  const [paused, setPaused] = useState(false);
  const { data: recent, refresh } = useAsync(fetchRecent);

  useEffect(() => {
    let retry;
    const lost = () => {
      setSocketId(undefined);
      setPaused(true);
      // Socket.IO retries network problems itself, but not a refusal by the server.
      clearTimeout(retry);
      if (!socket.active) retry = setTimeout(() => socket.connect(), RETRY_MS);
    };
    const connected = () => {
      setSocketId(socket.id);
      setPaused(false);
      refresh();
    };
    const listeners = {
      connect: connected,
      disconnect: lost,
      connect_error: lost,
      'notification:new': refresh,
      'notifications:read': refresh,
    };
    for (const [name, listener] of Object.entries(listeners)) socket.on(name, listener);
    socket.connect();
    return () => {
      for (const [name, listener] of Object.entries(listeners)) socket.off(name, listener);
      clearTimeout(retry);
      setSocketId(undefined);
      socket.disconnect();
    };
  }, [socket, refresh]);

  const value = useMemo(
    () => ({ socket, paused, recent, refreshRecent: refresh }),
    [socket, paused, recent, refresh],
  );
  return <LiveContext value={value}>{children}</LiveContext>;
}
