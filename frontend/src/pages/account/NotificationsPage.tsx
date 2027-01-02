import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Crown,
  Gift,
  Leaf,
  Moon,
  Package,
  Receipt,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { WebPushToggle } from '@/components/pwa/WebPushToggle';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import {
  useNotificationActions,
  useNotifications,
  useOrderAlertPreferences,
  useUpdateOrderAlertPreferences,
} from '@/lib/customerQueries';
import { classifyNotificationCategory, type NotificationCategory } from '@/lib/notificationCategory';
import { errorMessage } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';

function notificationIcon(title: string, message: string) {
  const text = `${title} ${message}`.toLowerCase();
  if (text.includes('vip') || text.includes('arbiter pass') || text.includes('birth month')) return Crown;
  if (text.includes('origin') || text.includes('brewing today')) return Leaf;
  if (text.includes('shift') || text.includes('clock in') || text.includes('clock out') || text.includes('task')) {
    return CalendarClock;
  }
  if (text.includes('low stock') || text.includes('stock check') || text.includes('reorder')) return Package;
  if (text.includes('order') || text.includes('ready') || text.includes('brew')) return Receipt;
  if (text.includes('reward') || text.includes('stamp') || text.includes('free')) return Gift;
  if (text.includes('promo') || text.includes('offer') || text.includes('welcome')) return Sparkles;
  return Bell;
}

function PreferenceToggle({
  label,
  description,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-2xl border border-ink-100 bg-ink-50/60 px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-brand-black">{label}</p>
        <p className="mt-0.5 text-xs text-ink-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-brand-green-dark' : 'bg-ink-200',
        )}
      >
        <span
          className={cn(
            'inline-block size-4.5 rounded-full bg-white shadow-xs transition-transform',
            checked ? 'translate-x-5.5' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { data: items = [], isLoading } = useNotifications();
  const { markRead, markAllRead, remove, clearAll } = useNotificationActions();
  const { data: prefs } = useOrderAlertPreferences();
  const updatePrefs = useUpdateOrderAlertPreferences();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [category, setCategory] = useState<'all' | NotificationCategory>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [quietStart, setQuietStart] = useState('21:00');
  const [quietEnd, setQuietEnd] = useState('08:00');
  const [prefSavedMsg, setPrefSavedMsg] = useState<string | null>(null);
  const [prefErr, setPrefErr] = useState<string | null>(null);

  useEffect(() => {
    if (!prefs) return;
    setQuietStart(prefs.quiet_hours_start ?? '21:00');
    setQuietEnd(prefs.quiet_hours_end ?? '08:00');
  }, [prefs]);

  const togglePref = (
    key: 'loyalty_and_vip' | 'announcements_and_promos' | 'featured_origins' | 'staff_reminders' | 'quiet_hours_enabled',
    current: boolean,
  ) => {
    setPrefSavedMsg(null);
    setPrefErr(null);
    updatePrefs.mutate(
      { [key]: !current },
      {
        onSuccess: () => setPrefSavedMsg('Preferences saved.'),
        onError: (err) => setPrefErr(errorMessage(err, 'Could not save preference.')),
      },
    );
  };

  const saveQuietHours = () => {
    setPrefSavedMsg(null);
    setPrefErr(null);
    updatePrefs.mutate(
      { quiet_hours_start: quietStart, quiet_hours_end: quietEnd },
      {
        onSuccess: () => setPrefSavedMsg('Quiet hours updated.'),
        onError: (err) => setPrefErr(errorMessage(err, 'Could not save quiet hours.')),
      },
    );
  };

  const quietDirty =
    Boolean(prefs) &&
    (quietStart !== (prefs?.quiet_hours_start ?? '21:00') ||
      quietEnd !== (prefs?.quiet_hours_end ?? '08:00'));

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);
  const tabFiltered = useMemo(
    () => (tab === 'unread' ? items.filter((n) => !n.read) : items),
    [items, tab],
  );
  const categoryCounts = useMemo(() => {
    const counts: Record<NotificationCategory, number> = {
      orders: 0,
      rewards: 0,
      staff: 0,
      news: 0,
    };
    for (const n of tabFiltered) {
      counts[classifyNotificationCategory(n)] += 1;
    }
    return counts;
  }, [tabFiltered]);
  const showStaffChip = Boolean(prefs?.is_staff_or_admin) || items.some((n) => classifyNotificationCategory(n) === 'staff');
  const visible = useMemo(
    () => (category === 'all' ? tabFiltered : tabFiltered.filter((n) => classifyNotificationCategory(n) === category)),
    [tabFiltered, category],
  );

  return (
    <div className="space-y-3.5 sm:space-y-6">
      <Seo title="Notifications" path="/account/notifications" />
      <WebPushToggle variant="light" />

      {prefs && (
        <section className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold sm:text-xl">Reminder &amp; Alert Preferences</h2>
              <p className="mt-0.5 text-xs text-ink-500 sm:text-sm">
                Choose which updates and reminders we send you. Order status updates always come through immediately.
              </p>
            </div>
            {prefSavedMsg && (
              <span role="status" className="inline-flex items-center gap-1 rounded-full bg-leaf-50 px-2.5 py-1 text-xs font-semibold text-brand-green-dark">
                <CheckCircle2 className="size-3.5" aria-hidden /> {prefSavedMsg}
              </span>
            )}
          </div>

          {prefErr && (
            <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {prefErr}
            </p>
          )}

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <PreferenceToggle
              label="Loyalty & Arbiter Pass VIP"
              description="Stamps earned, free snacks/coffee, ₱5,000 VIP unlock, birth-month drink & expiry warnings."
              checked={prefs.loyalty_and_vip ?? true}
              disabled={updatePrefs.isPending}
              onToggle={() => togglePref('loyalty_and_vip', prefs.loyalty_and_vip ?? true)}
            />
            <PreferenceToggle
              label="Announcements & Promos"
              description="New drinks, events, seasonal releases, and shop updates."
              checked={prefs.announcements_and_promos ?? true}
              disabled={updatePrefs.isPending}
              onToggle={() => togglePref('announcements_and_promos', prefs.announcements_and_promos ?? true)}
            />
            <PreferenceToggle
              label="Today's Featured Origins"
              description="Optional morning alert when fresh single-origin beans go live on bar."
              checked={prefs.featured_origins ?? false}
              disabled={updatePrefs.isPending}
              onToggle={() => togglePref('featured_origins', prefs.featured_origins ?? false)}
            />
            {prefs.is_staff_or_admin && (
              <PreferenceToggle
                label="Shift, Attendance & Task Reminders"
                description="Pre-shift clock-in nudges, missed clock-out alerts, due tasks & low-stock digests."
                checked={prefs.staff_reminders ?? true}
                disabled={updatePrefs.isPending}
                onToggle={() => togglePref('staff_reminders', prefs.staff_reminders ?? true)}
              />
            )}
          </div>

          <div className="mt-3 rounded-2xl border border-ink-100 bg-ink-50/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-white text-brand-green-dark shadow-xs">
                  <Moon className="size-4" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold text-brand-black">Quiet Hours (Asia/Manila)</p>
                  <p className="text-xs text-ink-500">
                    Pause scheduled marketing &amp; reminder alerts overnight. Urgent order alerts bypass quiet hours.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.quiet_hours_enabled ?? true}
                aria-label="Quiet Hours"
                disabled={updatePrefs.isPending}
                onClick={() => togglePref('quiet_hours_enabled', prefs.quiet_hours_enabled ?? true)}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50',
                  (prefs.quiet_hours_enabled ?? true) ? 'bg-brand-green-dark' : 'bg-ink-200',
                )}
              >
                <span
                  className={cn(
                    'inline-block size-4.5 rounded-full bg-white shadow-xs transition-transform',
                    (prefs.quiet_hours_enabled ?? true) ? 'translate-x-5.5' : 'translate-x-1',
                  )}
                />
              </button>
            </div>

            {(prefs.quiet_hours_enabled ?? true) && (
              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-ink-200/70 pt-3">
                <label className="text-xs font-semibold text-ink-600">
                  Start
                  <input
                    type="time"
                    value={quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                    className="mt-1 block h-9 rounded-xl border border-ink-200 bg-white px-2.5 text-sm font-medium text-brand-black"
                  />
                </label>
                <label className="text-xs font-semibold text-ink-600">
                  End
                  <input
                    type="time"
                    value={quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                    className="mt-1 block h-9 rounded-xl border border-ink-200 bg-white px-2.5 text-sm font-medium text-brand-black"
                  />
                </label>
                {quietDirty && (
                  <Button size="sm" loading={updatePrefs.isPending} onClick={saveQuietHours}>
                    Save Hours
                  </Button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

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

        {/* All / Unread Segmented Tabs + Category Filter Chips */}
        {items.length > 0 && (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex w-fit rounded-full border border-ink-200 bg-ink-50 p-1">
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

            <ScrollStrip
              fadeFrom="white"
              aria-label="Notification categories"
              contentClassName="flex items-center gap-1.5 py-0.5"
            >
              {(
                [
                  { id: 'all', label: 'All', count: tabFiltered.length },
                  { id: 'orders', label: 'Orders', count: categoryCounts.orders },
                  { id: 'rewards', label: 'Rewards & VIP', count: categoryCounts.rewards },
                  { id: 'news', label: 'News', count: categoryCounts.news },
                  ...(showStaffChip ? [{ id: 'staff' as const, label: 'Staff', count: categoryCounts.staff }] : []),
                ] as Array<{ id: 'all' | NotificationCategory; label: string; count: number }>
              ).map((chip) => {
                const active = category === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(chip.id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                      active
                        ? 'border-brand-green-dark bg-leaf-50 text-brand-green-dark'
                        : 'border-ink-200 bg-white text-ink-600 hover:border-brand-green/40 hover:text-brand-black',
                    )}
                  >
                    {chip.label}
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        active ? 'bg-brand-green-dark/10 text-brand-green-dark' : 'bg-ink-100 text-ink-600',
                      )}
                    >
                      {chip.count}
                    </span>
                  </button>
                );
              })}
            </ScrollStrip>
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
              title={
                category !== 'all'
                  ? 'No notifications in this category'
                  : tab === 'unread'
                    ? 'No unread notifications'
                    : 'No notifications yet'
              }
              description={
                category !== 'all'
                  ? 'Try switching categories or view all recent updates.'
                  : tab === 'unread'
                    ? 'You have read all your recent updates.'
                    : 'Order updates, reward alerts, and promos will appear here.'
              }
              action={
                category !== 'all' ? (
                  <Button variant="outline" size="sm" onClick={() => setCategory('all')}>
                    Show All Categories
                  </Button>
                ) : tab === 'unread' ? (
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
