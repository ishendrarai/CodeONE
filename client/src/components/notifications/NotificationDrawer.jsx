import { CheckCheck, X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import {
  useMarkAllNotificationsAsRead,
  useMarkNotificationAsRead,
  useNotifications,
} from '../../hooks/useNotifications';

export default function NotificationDrawer({ onClose }) {
  const { data, isLoading, isError } = useNotifications();
  const markRead = useMarkNotificationAsRead();
  const markAllRead = useMarkAllNotificationsAsRead();
  const notifications = data?.notifications || [];

  return (
    <div className="fixed inset-0 z-50" role="presentation">
      <button
        type="button"
        aria-label="Close notifications"
        className="absolute inset-0 h-full w-full cursor-default bg-black/30"
        onClick={onClose}
      />
      <section
        aria-label="Notifications"
        aria-modal="true"
        role="dialog"
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-app-border bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-app-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Notifications</h2>
            <p className="mt-0.5 text-xs text-ink-secondary">{data?.unreadCount || 0} unread</p>
          </div>
          <div className="flex items-center gap-2">
            {!!data?.unreadCount && (
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                disabled={markAllRead.isPending}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-accent hover:bg-accent-subtle disabled:opacity-50"
              >
                <CheckCheck aria-hidden="true" size={14} />
                Mark all as read
              </button>
            )}
            <button
              type="button"
              aria-label="Close notifications"
              onClick={onClose}
              className="rounded-md p-2 text-ink-secondary hover:bg-app-hover hover:text-ink"
            >
              <X aria-hidden="true" size={18} />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          {isLoading && <p className="p-5 text-sm text-ink-secondary">Loading notifications…</p>}
          {isError && (
            <p role="alert" className="p-5 text-sm text-verdict-wa">
              Notifications could not be loaded. Please try again.
            </p>
          )}
          {!isLoading && !isError && notifications.length === 0 && (
            <p className="p-8 text-center text-sm text-ink-secondary">You’re all caught up.</p>
          )}
          <ul>
            {notifications.map((notification) => (
              <li
                key={notification.id}
                className={`border-b border-app-border px-5 py-4 ${notification.readAt ? '' : 'bg-accent-subtle/30'}`}
              >
                <div className="flex gap-3">
                  <span
                    aria-label={notification.readAt ? 'Read' : 'Unread'}
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.readAt ? 'bg-transparent' : 'bg-accent'}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{notification.title}</p>
                    {notification.body && (
                      <p className="mt-1 text-sm leading-5 text-ink-secondary">{notification.body}</p>
                    )}
                    <time
                      className="mt-2 block text-xs text-ink-muted"
                      dateTime={notification.createdAt}
                    >
                      {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                    </time>
                  </div>
                  {!notification.readAt && (
                    <button
                      type="button"
                      onClick={() => markRead.mutate(notification.id)}
                      disabled={markRead.isPending}
                      className="shrink-0 self-start rounded-md px-2 py-1 text-xs text-accent hover:bg-accent-subtle disabled:opacity-50"
                    >
                      Mark as read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
