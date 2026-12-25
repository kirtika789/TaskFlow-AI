import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { getErrorMessage } from '../api/client.js';
import { acceptInvitation, previewInvitation } from '../api/teams.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import { LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.js';
import { ROLE_LABELS } from '../lib/roles.js';

function Actions({ invitation, token }) {
  const { status, user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  if (status !== 'authenticated') {
    // Both pages return here afterwards, with the invited address filled in.
    const state = { from: location, email: invitation.email };
    return (
      <div className="space-y-3">
        <Button as={Link} to="/register" state={state} className="w-full">
          Create an account
        </Button>
        <Button as={Link} to="/login" state={state} variant="secondary" className="w-full">
          I already have an account
        </Button>
      </div>
    );
  }

  if (user.email !== invitation.email) {
    return (
      <div className="space-y-4">
        <Alert>
          You are signed in as {user.email}. Sign in as {invitation.email} to accept.
        </Alert>
        <Button
          busy={busy}
          className="w-full"
          onClick={() =>
            run(async () => {
              await logout();
              setBusy(false);
            })
          }
        >
          Sign out
        </Button>
        {error && <Alert>{error}</Alert>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Alert>{error}</Alert>
      <Button
        busy={busy}
        className="w-full"
        onClick={() =>
          run(async () => {
            const teamId = await acceptInvitation(token);
            navigate(`/teams/${teamId}`, { replace: true });
          })
        }
      >
        {busy ? 'Joining…' : `Join ${invitation.teamName}`}
      </Button>
    </div>
  );
}

function InviteDetails({ token }) {
  const auth = useAuth();
  const load = useCallback(() => previewInvitation(token), [token]);
  const { loading, data: invitation, error, reload } = useAsync(load);

  if (loading || auth.status === 'loading') return <Loading />;
  if (error || auth.status === 'error') {
    return (
      <>
        <h1 className="mb-4 text-2xl font-semibold tracking-tight">Invitation unavailable</h1>
        <LoadError
          message={error ?? auth.error}
          onRetry={() => {
            reload();
            if (auth.status === 'error') auth.retry();
          }}
        />
        <p className="mt-4 text-sm text-muted">
          If this keeps happening, ask the person who invited you for a new link.
        </p>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-balance break-words">
        Join {invitation.teamName}
      </h1>
      <p className="mt-2 mb-6 text-sm text-muted">
        <span className="break-words">{invitation.email}</span> has been invited as{' '}
        {ROLE_LABELS[invitation.role]}.
      </p>
      <Actions invitation={invitation} token={token} />
    </>
  );
}

export default function Invite() {
  const token = useLocation().hash.slice(1);
  return <InviteDetails key={token} token={token} />;
}
