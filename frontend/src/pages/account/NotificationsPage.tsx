import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { WebPushToggle } from '@/components/pwa/WebPushToggle';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/primitives';
import { useNotificationActions, useNotifications } from '@/lib/customerQueries';
import { cn, formatDate } from '@/lib/utils';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { data: items = [], isLoading } = useNotifications();
  const { markRead, markAllRead, remove, clearAll } = useNotificationActions();

  const unreadCount = items.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <Seo title="Notifications" path="/account/notifications" />
      <WebPushToggle variant="light" />

      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold">Notifications</h2>
            <p className="mt-1 text-sm text-ink-500">
              {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
            </p>
          </div>
          {items.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {unreadCount > 0 && (
                <Button variant="outline" size="sm" loading={markAllRead.isPending} onClick={() => markAllRead.mutate()}>
                  <CheckCheck className="size-4" aria-hidden /> Mark all read
                </Button>
              )}
              <Button variant="ghost" size="sm" loading={clearAll.isPending} onClick={() => clearAll.mutate()}>
                Clear all
              </Button>
            </div>
          )}
        </div>

        <div className="mt-6">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 rounded-2xl" />
              <Skeleton className="h-20 rounded-2xl" />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Bell className="size-6" />}
              title="No notifications yet"
              description="Order updates, reward alerts, and promos will appear here."
            />
          ) : (
            <ul className="space-y-3">
              {items.map((n) => {
                const actionObj = typeof n.action === 'object' && n.action !== null ? n.action : null;
                const actionUrl = actionObj?.url?.startsWith('/') ? actionObj.url : null;
                const actionLabel = actionObj?.label || 'View';

                return (
                <li
                  key={n.id}
                  className={cn(
                    'flex items-start justify-between gap-4 rounded-2xl border p-4 transition-colors',
                    n.read ? 'border-ink-100 bg-white' : 'border-brand-green/30 bg-leaf-50',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.read) markRead.mutate(n.id);
                      if (actionUrl) {
                        navigate(actionUrl);
                      }
                    }}
                    className="flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      {!n.read && <span className="size-2 rounded-full bg-brand-green" aria-hidden />}
                      <p className="font-semibold text-brand-black">{n.title}</p>
                    </div>
                    <p className="mt-1 text-sm text-ink-700">{n.message}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                      <span className="text-ink-500">{formatDate(n.createdAt)}</span>
                      {actionUrl && (
                        <span className="font-semibold text-brand-green-dark">
                          {actionLabel} →
                        </span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete notification"
                    onClick={() => remove.mutate(n.id)}
                    className="rounded-full p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
