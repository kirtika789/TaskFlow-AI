import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

/** Render only while open. The native dialog handles focus trapping and Escape. */
export default function Modal({ title, onClose, wide = false, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className={`m-auto w-[calc(100%-2rem)] rounded-xl bg-surface p-6 text-ink shadow-xl backdrop:bg-scrim/60 ${
        wide ? 'max-w-3xl' : 'max-w-md'
      }`}
    >
      <h2 id={titleId} className="pr-10 text-lg font-semibold">
        {title}
      </h2>
      {children}
      {/* Last in the DOM so the first form field receives focus when the dialog opens. */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-4 right-4 grid size-10 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </dialog>
  );
}
