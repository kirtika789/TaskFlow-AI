import { Bell, Check, CheckCheck } from 'lucide-react';
import { useCallback, useState } from 'react';
import { getErrorMessage } from '../api/client.js';
import { fetchNotifications, markAllRead, markRead } from '../api/notifications.js';
import NotificationLink from '../components/notifications/NotificationLink.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { EmptyState, LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useLive, useLiveEvent } from '../hooks/useLive.js';

const PAGE_SIZE = 20;
const FILTERS = [
  { label: 'All', unread: false },
  { label: 'Unread', unread: true },
];

export default function Notifications() {
  const { refreshRecent } = useLive();
  const [{ unread, page }, setQuery] = useState({ unread: false, page: 1 });
  const load = useCallback(
    () => fetchNotifications({ unread: unread || undefined, page, pageSize: PAGE_SIZE }),
    [unread, page],
  );
  const { loading, data, error, reload, refresh } = useAsync(load);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  useLiveEvent('connect', refresh);
  useLiveEvent('notification:new', refresh);
  useLiveEvent('notifications:read', refresh);

  const run = async (action) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
      refresh();
      refreshRecent();
    } catch (problem) {
      setFailure(getErrorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Assignments, comments, deadlines and project updates."
        actions={
          <Button
            variant="secondary"
            disabled={busy || !data?.unreadCount}
            onClick={() => run(markAllRead)}
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            Mark all as read
          </Button>
        }
      />
      <div role="group" aria-label="Filter notifications" className="mb-4 flex gap-1">
        {FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            aria-pressed={unread === filter.unread}
            onClick={() => setQuery({ unread: filter.unread, page: 1 })}
            className={`h-9 rounded-lg px-3 text-sm font-medium ${
              unread === filter.unread
                ? 'bg-brand-soft text-brand-strong'
                : 'text-muted hover:text-ink'
            }`}
          >
            {filter.label}
            {filter.unread && data?.unreadCount > 0 && ` (${data.unreadCount})`}
          </button>
        ))}
      </div>
      <Alert className="mb-4">{failure}</Alert>

      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data?.notifications.length === 0 && (
        <EmptyState
          icon={Bell}
          title={unread ? 'You are all caught up' : 'No notifications yet'}
          description="You will hear here when someone assigns you a task, comments on it, or a deadline is close."
        />
      )}
      {data?.notifications.length > 0 && (
        <Card as="ul" className="divide-y divide-line overflow-hidden">
          {data.notifications.map((notification) => (
            <li key={notification.id} className="flex items-center">
              <NotificationLink
                notification={notification}
                className="min-w-0 flex-1 px-4 py-4 sm:px-5"
              />
              {!notification.isRead && (
                <Button
                  variant="ghost"
                  disabled={busy}
                  aria-label="Mark as read"
                  onClick={() => run(() => markRead(notification.id))}
                  className="mr-2 shrink-0"
                >
                  <Check className="size-4 sm:hidden" aria-hidden="true" />
                  <span className="hidden sm:inline">Mark as read</span>
                </Button>
              )}
            </li>
          ))}
        </Card>
      )}
      {data && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={data.total}
          onChange={(next) => setQuery({ unread, page: next })}
        />
      )}
    </>
  );
}
