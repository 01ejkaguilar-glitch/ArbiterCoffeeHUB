import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, CheckCheck, Gift, Receipt, Sparkles, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { WebPushToggle } from '@/components/pwa/WebPushToggle';
import { Button } from '@/components/ui/Button';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useNotificationActions, useNotifications } from '@/lib/customerQueries';
import { cn, formatDate } from '@/lib/utils';

function notificationIcon(title: string, message: string) {
  const text = `${title} ${message}`.toLowerCase();
  if (text.includes('order') || text.includes('ready') || text.includes('brew')) return Receipt;
  if (text.includes('reward') || text.includes('stamp') || text.includes('free')) return Gift;
  if (text.includes('promo') || text.includes('offer') || text.includes('welcome')) return Sparkles;
  return Bell;
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { data: items = [], isLoading } = useNotifications();
  const { markRead, markAllRead, remove, clearAll } = useNotificationActions();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);
  const visible = useMemo(
    () => (tab === 'unread' ? items.filter((n) => !n.read) : items),
    [items, tab],
  );

  return (
    <div className="space-y-3.5 sm:space-y-6">
      <Seo title="Notifications" path="/account/notifications" />
      <WebPushToggle variant="light" />

      <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
        <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold sm:text-2xl">Notifications</h2>
              {unreadCount > 0 && (
                <Badge tone="green" className="tabular-nums">
                  {unreadCount} new
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-ink-500">
              {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
            </p>
          </div>

          {items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {unreadCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  loading={markAllRead.isPending}
                  onClick={() => markAllRead.mutate()}
                >
                  <CheckCheck className="size-4" aria-hidden /> Mark all read
                </Button>
              )}

              {confirmClear ? (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs">
                  <span className="font-medium text-red-800">Clear all?</span>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-full px-2 py-0.5 font-semibold text-ink-600 hover:bg-white"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    disabled={clearAll.isPending}
                    onClick={() => {
                      clearAll.mutate();
                      setConfirmClear(false);
                    }}
                    className="rounded-full bg-red-600 px-2.5 py-0.5 font-semibold text-white hover:bg-red-700"
                  >
                    Yes
                  </button>
                </div>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
                  Clear all
                </Button>
              )}
            </div>
          )}
        </div>

        {/* All / Unread Segmented Tabs */}
        {items.length > 0 && (
          <div className="mt-5 inline-flex rounded-full border border-ink-200 bg-ink-50 p-1">
            {(
              [
                { id: 'all', label: 'All', count: items.length },
                { id: 'unread', label: 'Unread', count: unreadCount },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                  tab === t.id ? 'bg-brand-green-dark text-white shadow-xs' : 'text-ink-600 hover:text-brand-black',
                )}
              >
                {t.label}
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                    tab === t.id ? 'bg-white/20 text-white' : 'bg-white text-ink-600',
                  )}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="mt-5">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 rounded-2xl" />
              <Skeleton className="h-20 rounded-2xl" />
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<Bell className="size-6" />}
              title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              description={
                tab === 'unread'
                  ? 'You have read all your recent updates.'
                  : 'Order updates, reward alerts, and promos will appear here.'
              }
              action={
                tab === 'unread' ? (
                  <Button variant="outline" size="sm" onClick={() => setTab('all')}>
                    View All Updates
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {visible.map((n) => {
                const actionObj = typeof n.action === 'object' && n.action !== null ? n.action : null;
                const actionUrl = actionObj?.url?.startsWith('/') ? actionObj.url : null;
                const actionLabel = actionObj?.label || 'View';
                const Icon = notificationIcon(n.title, n.message);

                return (
                  <li
                    key={n.id}
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-2xl border p-4 transition-colors',
                      n.read ? 'border-ink-100 bg-white' : 'border-brand-green/35 bg-leaf-50/75',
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
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl',
                          n.read ? 'bg-ink-100 text-ink-500' : 'bg-brand-green-dark text-white',
                        )}
                      >
                        <Icon className="size-4" aria-hidden />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {!n.read && <span className="size-2 shrink-0 rounded-full bg-brand-green" aria-hidden />}
                          <p className="truncate font-semibold text-brand-black">{n.title}</p>
                        </div>
                        <p className="mt-1 text-sm leading-snug text-ink-700">{n.message}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                          <span className="text-ink-500">{formatDate(n.createdAt)}</span>
                          {actionUrl && (
                            <span className="inline-flex items-center gap-1 font-semibold text-brand-green-dark">
                              {actionLabel} <ArrowRight className="size-3" aria-hidden />
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={() => remove.mutate(n.id)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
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
