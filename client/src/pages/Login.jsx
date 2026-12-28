import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { getErrorMessage } from '../api/client.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useForm } from '../hooks/useForm.js';

function DemoButton() {
  const { startDemo } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    // The demo opens on the dashboard, not on a page of someone else's that led here.
    navigate('.', { replace: true, state: null });
    try {
      await startDemo();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };
  return (
    <div className="mt-6 border-t border-line pt-6">
      <Button variant="secondary" busy={busy} onClick={start} className="w-full">
        {busy ? 'Preparing your demo…' : 'Try the demo'}
      </Button>
      <p className="mt-2 text-center text-sm text-muted">
        {busy
          ? 'The first start can take about a minute.'
          : 'No sign-up needed. You get your own copy with sample data.'}
      </p>
      <Alert className="mt-3">{error}</Alert>
    </div>
  );
}

export default function Login() {
  const { login } = useAuth();
  const { state } = useLocation();
  // On success the route guard redirects to the page the user originally asked for.
  const form = useForm({ email: state?.email ?? '', password: '' }, login);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1 text-sm text-muted">
        New here?{' '}
        <Link to="/register" state={state} className="font-medium text-brand hover:underline">
          Create an account
        </Link>
      </p>
      <form onSubmit={form.handleSubmit} noValidate className="mt-6 space-y-4">
        <Alert>{form.formError}</Alert>
        <Field label="Email" type="email" autoComplete="email" {...form.field('email')} />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          {...form.field('password')}
        />
        <Button type="submit" busy={form.busy} className="w-full">
          {form.busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <DemoButton />
    </>
  );
}
