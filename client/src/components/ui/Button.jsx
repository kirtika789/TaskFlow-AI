const variants = {
  primary: 'bg-brand text-on-brand hover:bg-brand-strong',
  secondary: 'border border-line bg-surface text-ink hover:bg-canvas',
  danger: 'bg-danger text-on-danger hover:bg-danger-strong',
  ghost: 'text-muted hover:bg-canvas hover:text-ink',
};

export default function Button({
  as: Tag = 'button',
  variant = 'primary',
  busy = false,
  className = '',
  disabled,
  ...props
}) {
  return (
    <Tag
      {...(Tag === 'button' && { type: 'button', disabled: disabled || busy })}
      aria-busy={busy || undefined}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
