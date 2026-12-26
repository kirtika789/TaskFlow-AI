import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage, isTemporary } from '../api/client.js';

/**
 * Loads data on mount and again on reload() or refresh(). Pass a stable function.
 * refresh() is for background updates: a passing network problem keeps what is on screen.
 */
export function useAsync(load) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [attempt, setAttempt] = useState({ background: false });

  useEffect(() => {
    let active = true;
    load()
      .then((data) => active && setState({ loading: false, data, error: null }))
      .catch((error) => {
        if (!active) return;
        setState((current) =>
          attempt.background && current.data && isTemporary(error)
            ? current
            : { loading: false, data: null, error: getErrorMessage(error) },
        );
      });
    return () => {
      active = false;
    };
  }, [load, attempt]);

  /** Shows a change immediately, before the server confirms it. */
  const setData = useCallback(
    (update) => setState((current) => ({ ...current, data: update(current.data) })),
    [],
  );
  const reload = useCallback(() => setAttempt({ background: false }), []);
  const refresh = useCallback(() => setAttempt({ background: true }), []);
  return { ...state, reload, refresh, setData };
}
