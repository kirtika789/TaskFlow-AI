import { LoaderCircle } from 'lucide-react';
import Alert from './Alert.jsx';
import Button from './Button.jsx';
import Card from './Card.jsx';

export function Loading({ label = 'Loading…', className = 'py-16' }) {
  return (
    <p
      role="status"
      className={`flex items-center justify-center gap-2 text-sm text-muted ${className}`}
    >
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      {label}
    </p>
  );
}

export function LoadError({ message, onRetry }) {
  return (
    <Alert className="flex flex-wrap items-center justify-between gap-3">
      {message}
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </Alert>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-xl bg-brand-soft text-brand-strong">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-semibold">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </Card>
  );
}
