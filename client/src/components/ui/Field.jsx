import { useId } from 'react';

const controlClass =
  'w-full rounded-lg border bg-surface px-3 text-sm transition-colors placeholder:text-muted/70 disabled:bg-canvas disabled:text-muted';

/** `trailing` is a control placed inside the right end of the input. */
export default function Field({
  as: Tag = 'input',
  label,
  hint,
  error,
  className = '',
  trailing,
  children,
  ...props
}) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <Tag
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`${controlClass} ${Tag === 'textarea' ? 'min-h-24 py-2' : 'h-10'} ${trailing ? 'pr-10' : ''} ${
            error ? 'border-danger' : 'border-line hover:border-muted/60'
          }`}
          {...props}
        >
          {children}
        </Tag>
        {trailing}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
