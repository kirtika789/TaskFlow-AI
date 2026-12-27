import { Bell } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router';
import { useLive } from '../../hooks/useLive.js';
import NotificationLink from './NotificationLink.jsx';

export default function NotificationBell() {
  const { recent } = useLive();
  const ref = useRef(null);
  const close = () => ref.current.hidePopover();
  const unread = recent?.unreadCount ?? 0;

  return (
    <>
      <button
        type="button"
        popoverTarget="notification-menu"
        aria-label={`Notifications, ${unread} unread`}
        className="relative grid size-10 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1 right-0.5 min-w-4.5 rounded-full bg-danger px-1 text-center text-[11px] leading-4.5 font-semibold text-on-danger tabular-nums"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <div
        ref={ref}
        id="notification-menu"
        popover="auto"
        className="fixed inset-auto top-15 right-4 m-0 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-surface text-ink shadow-lg lg:right-8"
      >
        <p className="border-b border-line px-4 py-3 text-sm font-semibold">Notifications</p>
        {recent?.notifications.length > 0 ? (
          <ul className="max-h-[60dvh] divide-y divide-line overflow-y-auto">
            {recent.notifications.map((notification) => (
              <li key={notification.id}>
                <NotificationLink
                  notification={notification}
                  onOpen={close}
                  className="px-4 py-3"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-muted">
            {recent ? 'Nothing yet.' : 'Notifications could not be loaded.'}
          </p>
        )}
        <Link
          to="/notifications"
          onClick={close}
          className="block border-t border-line px-4 py-3 text-center text-sm font-medium text-brand hover:bg-canvas focus-visible:-outline-offset-2"
        >
          See all notifications
        </Link>
      </div>
    </>
  );
}
