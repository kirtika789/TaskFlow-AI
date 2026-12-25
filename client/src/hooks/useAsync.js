import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client.js';

/** Loads data on mount and on reload(). Pass a stable function. */
export function useAsync(load) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    load()
      .then((data) => active && setState({ loading: false, data, error: null }))
      .catch(
        (error) =>
          active && setState({ loading: false, data: null, error: getErrorMessage(error) }),
      );
    return () => {
      active = false;
    };
  }, [load, attempt]);

  /** Shows a change immediately, before the server confirms it. */
  const setData = useCallback(
    (update) => setState((current) => ({ ...current, data: update(current.data) })),
    [],
  );
  const reload = useCallback(() => setAttempt((current) => current + 1), []);
  return { ...state, reload, setData };
}
