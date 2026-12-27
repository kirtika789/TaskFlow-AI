import {
  AlarmClock,
  CircleCheck,
  FolderKanban,
  MessageSquare,
  TriangleAlert,
  UserPlus,
} from 'lucide-react';
import { Link } from 'react-router';
import { markRead } from '../../api/notifications.js';
import { useLive } from '../../hooks/useLive.js';
import { formatTime } from '../../lib/format.js';

const TYPES = {
  TASK_ASSIGNED: { icon: UserPlus, tone: 'bg-brand-soft text-brand-strong' },
  TASK_COMMENTED: { icon: MessageSquare, tone: 'bg-info/10 text-info' },
  TASK_DUE_SOON: { icon: AlarmClock, tone: 'bg-warning/10 text-warning' },
  TASK_OVERDUE: { icon: TriangleAlert, tone: 'bg-danger/10 text-danger' },
  TASK_COMPLETED: { icon: CircleCheck, tone: 'bg-success/10 text-success' },
  PROJECT_UPDATED: { icon: FolderKanban, tone: 'bg-brand-soft text-brand-strong' },
};

/** Deleted projects and tasks have nothing left to open. */
function targetOf({ relatedProjectId, relatedTaskId }) {
  if (!relatedProjectId) return '/notifications';
  return `/projects/${relatedProjectId}${relatedTaskId ? `?task=${relatedTaskId}` : ''}`;
}

/** Opens what the notification is about and marks it as read. */
export default function NotificationLink({ notification, onOpen, className = '' }) {
  const { refreshRecent } = useLive();
  const { icon: Icon, tone } = TYPES[notification.type];

  const open = () => {
    onOpen?.();
    // If this fails it simply stays unread.
    if (!notification.isRead) {
      markRead(notification.id)
        .then(refreshRecent)
        .catch(() => {});
    }
  };

  return (
    <Link
      to={targetOf(notification)}
      onClick={open}
      className={`flex items-start gap-3 text-sm transition-colors hover:bg-canvas focus-visible:-outline-offset-2 ${className}`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block break-words ${notification.isRead ? '' : 'font-medium'}`}>
          {notification.message}
        </span>
        <span className="mt-0.5 block text-xs text-muted">
          {notification.project && `${notification.project.name} · `}
          <time dateTime={notification.createdAt}>{formatTime(notification.createdAt)}</time>
        </span>
      </span>
      {!notification.isRead && (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand">
          <span className="sr-only">Unread</span>
        </span>
      )}
    </Link>
  );
}
