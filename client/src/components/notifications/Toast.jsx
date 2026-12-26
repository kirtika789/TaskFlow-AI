import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLiveEvent } from '../../hooks/useLive.js';
import NotificationLink from './NotificationLink.jsx';

const VISIBLE_MS = 7_000;

/** Shows the newest notification briefly. It stays in the bell menu afterwards. */
export default function Toast() {
  const [notification, setNotification] = useState(null);
  const close = () => setNotification(null);
  useLiveEvent('notification:new', setNotification);

  useEffect(() => {
    if (!notification) return undefined;
    const timer = setTimeout(() => setNotification(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [notification]);

  return (
    <div role="status" className="fixed right-4 bottom-4 z-30 w-96 max-w-[calc(100vw-2rem)]">
      {notification && (
        <div className="flex items-start overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
          <NotificationLink
            notification={notification}
            onOpen={close}
            className="min-w-0 flex-1 p-4"
          />
          <button
            type="button"
            onClick={close}
            aria-label="Dismiss notification"
            className="m-2 grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
