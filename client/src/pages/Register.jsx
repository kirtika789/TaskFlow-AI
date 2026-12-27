import { Link, useLocation } from 'react-router';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useForm } from '../hooks/useForm.js';

export default function Register() {
  const { register } = useAuth();
  const { state } = useLocation();
  const form = useForm({ name: '', email: state?.email ?? '', password: '' }, register);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted">
        Already have one?{' '}
        <Link to="/login" state={state} className="font-medium text-brand hover:underline">
          Sign in
        </Link>
      </p>
      <form onSubmit={form.handleSubmit} noValidate className="mt-6 space-y-4">
        <Alert>{form.formError}</Alert>
        <Field label="Name" autoComplete="name" {...form.field('name')} />
        <Field label="Email" type="email" autoComplete="email" {...form.field('email')} />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          hint="At least 8 characters"
          {...form.field('password')}
        />
        <Button type="submit" busy={form.busy} className="w-full">
          {form.busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </>
  );
}
