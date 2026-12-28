import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import { LoadError, Loading } from '../ui/States.jsx';

function SessionGate({ children }) {
  const { status, waking, error, retry } = useAuth();
  if (waking) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-4 p-4 text-center">
        <Loading className="" />
        <p role="status" className="text-sm text-muted">
          The server is waking up. This can take about a minute, and the page opens by itself.
        </p>
      </main>
    );
  }
  if (status === 'loading') return <Loading className="min-h-dvh" />;
  if (status === 'error') {
    return (
      <main className="mx-auto grid min-h-dvh max-w-lg content-center p-4">
        <LoadError message={error} onRetry={retry} />
      </main>
    );
  }
  return children;
}

function SignedInOnly() {
  const { status, signedOut } = useAuth();
  const location = useLocation();
  if (status === 'authenticated') return <Outlet />;
  // After choosing to sign out, the next person should not land on the previous page.
  return <Navigate to="/login" replace state={signedOut ? null : { from: location }} />;
}

function SignedOutOnly() {
  const { status } = useAuth();
  const { state } = useLocation();
  return status === 'authenticated' ? <Navigate to={state?.from ?? '/'} replace /> : <Outlet />;
}

export const RequireAuth = () => (
  <SessionGate>
    <SignedInOnly />
  </SessionGate>
);

export const GuestOnly = () => (
  <SessionGate>
    <SignedOutOnly />
  </SessionGate>
);
