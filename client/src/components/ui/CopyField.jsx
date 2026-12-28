import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import Button from './Button.jsx';

/** A read-only value with a button that copies it. */
export default function CopyField({ label, value }) {
  const [status, setStatus] = useState(null);
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => setStatus('copied'),
      () => setStatus('failed'),
    );
  const Icon = status === 'copied' ? Check : Copy;

  return (
    <>
      <div className="flex gap-2">
        <input
          readOnly
          aria-label={label}
          value={value}
          onFocus={(event) => event.target.select()}
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm"
        />
        <Button onClick={copy}>
          <Icon className="size-4" aria-hidden="true" />
          <span aria-live="polite">{status === 'copied' ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
      {status === 'failed' && (
        <p role="alert" className="text-sm text-danger">
          Your browser blocked copying. Select the link and copy it yourself.
        </p>
      )}
    </>
  );
}
