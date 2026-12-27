import { Link, useLocation } from 'react-router';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useForm } from '../hooks/useForm.js';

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
    </>
  );
}
