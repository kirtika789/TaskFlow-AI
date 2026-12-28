import { createContext, use, useEffect, useEffectEvent } from 'react';

export const LiveContext = createContext(null);
export const useLive = () => use(LiveContext);

const REFRESH_DELAY_MS = 250;
const OVERVIEW_INTERVAL_MS = 2_000;

/** Calls the latest handler whenever the server sends the event. */
export function useLiveEvent(name, handler) {
  const { socket } = useLive();
  const onEvent = useEffectEvent(handler);
  useEffect(() => {
    const listener = (payload) => onEvent(payload);
    socket.on(name, listener);
    return () => socket.off(name, listener);
  }, [socket, name]);
}

/** Runs `refresh` when a team changes, and after reconnecting. Without an id, for any team. */
export function useTeamChanges(refresh, teamId) {
  useLiveEvent('connect', refresh);
  useLiveEvent('team:changed', (event) => {
    if (!teamId || event.teamId === teamId) refresh();
  });
}

const WORK_EVENTS = [
  'connect',
  'work:changed',
  'team:changed',
  'access:changed',
  'notification:new',
];

/**
 * For pages that cover many projects. `refresh` runs shortly after a change in any project the
 * person can open. While a team is busy it runs at most every two seconds.
 */
export function useWorkChanges(refresh) {
  const { socket } = useLive();
  const onChange = useEffectEvent(refresh);

  useEffect(() => {
    let timer;
    let lastRun = 0;
    const schedule = () => {
      if (timer) return;
      const wait = Math.max(REFRESH_DELAY_MS, lastRun + OVERVIEW_INTERVAL_MS - Date.now());
      timer = setTimeout(() => {
        timer = undefined;
        lastRun = Date.now();
        onChange();
      }, wait);
    };
    for (const name of WORK_EVENTS) socket.on(name, schedule);
    return () => {
      clearTimeout(timer);
      for (const name of WORK_EVENTS) socket.off(name, schedule);
    };
  }, [socket]);
}

/**
 * Follows one project while the page is open. `refresh` runs shortly after changes, so a burst
 * causes one reload, and after every (re)join, which picks up anything missed in between.
 */
export function useProjectRoom(projectId, refresh) {
  const { socket } = useLive();
  const onChange = useEffectEvent(refresh);

  useEffect(() => {
    let timer;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onChange(), REFRESH_DELAY_MS);
    };
    const join = () => socket.emit('project:join', projectId, schedule);
    const changed = (event) => event.projectId === projectId && schedule();
    const accessChanged = ({ projectIds }) => projectIds.includes(projectId) && join();

    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('project:changed', changed);
    socket.on('access:changed', accessChanged);
    return () => {
      clearTimeout(timer);
      socket.off('connect', join);
      socket.off('project:changed', changed);
      socket.off('access:changed', accessChanged);
      if (socket.connected) socket.emit('project:leave');
    };
  }, [socket, projectId]);
}
