import { useCallback, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth.js';
import { getErrorMessage, onSessionEnd } from '../api/client.js';
import { AuthContext } from '../hooks/useAuth.js';
import { browserTimeZone } from '../lib/timeZone.js';

/** status: loading | authenticated | anonymous | error */
export default function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });
  const [attempt, setAttempt] = useState(0);

  const setUser = useCallback((user) => setState({ status: 'authenticated', user }), []);

  useEffect(() => {
    let active = true;
    onSessionEnd(() => setState({ status: 'anonymous', user: null }));
    authApi
      .fetchMe(() => active && setState({ status: 'loading', user: null, waking: true }))
      .then((user) => active && setUser(user))
      .catch((error) => {
        // The interceptor has already handled a 401: that is simply "not signed in".
        if (!active || error.response?.status === 401) return;
        setState({ status: 'error', user: null, error: getErrorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [attempt, setUser]);

  const value = useMemo(
    () => ({
      ...state,
      setUser,
      login: async (input) => setUser(await authApi.login(input)),
      register: async (input) => {
        setUser(await authApi.register({ ...input, timeZone: browserTimeZone() }));
      },
      startDemo: async () => setUser(await authApi.startDemo()),
      logout: async () => {
        await authApi.logout();
        setState({ status: 'anonymous', user: null, signedOut: true });
      },
      retry: () => {
        setState({ status: 'loading', user: null });
        setAttempt((current) => current + 1);
      },
    }),
    [state, setUser],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
