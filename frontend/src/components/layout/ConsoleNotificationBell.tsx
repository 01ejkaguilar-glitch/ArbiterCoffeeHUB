import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BellOff,
  CheckCheck,
  Receipt,
  ShoppingBag,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  useNotificationActions,
  useNotifications,
  useOrderAlertPreferences,
  useUpdateOrderAlertPreferences,
} from '@/lib/customerQueries';
import {
  fetchPushStatus,
  getBrowserPushSubscription,
  isIosNonStandalone,
  isPushSupported,
  sendTestPush,
  subscribeToWebPush,
  unsubscribeFromWebPush,
} from '@/lib/webPush';
import { isNativeApp } from '@/lib/nativeApp';
import {
  NATIVE_PUSH_CHANGED_EVENT,
  disableNativePush,
  enableNativePush,
  getNativePushPermissionState,
  getStoredNativePushToken,
} from '@/lib/nativePush';
import { errorMessage } from '@/lib/api';
import {
  cn,
  formatDate,
  isNotificationSoundEnabled,
  playChime,
  setNotificationSoundEnabled,
} from '@/lib/utils';
import type { AppNotification } from '@/types/api';

function extractActionUrl(action: AppNotification['action']): string | undefined {
  if (!action) return undefined;
  if (typeof action === 'string') return action.trim() || undefined;
  return typeof action.url === 'string' && action.url.trim() ? action.url : undefined;
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatDate(iso);
}

function ToggleSwitch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-brand-green' : 'bg-ink-200',
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block size-4.5 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-4.5' : 'translate-x-0',
        )}
      />
    </button>
  );
}

export function ConsoleNotificationBell({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'list' | 'settings'>('list');
  const [soundEnabled, setSoundEnabled] = useState(() => isNotificationSoundEnabled());
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const { data: notifications = [] } = useNotifications();
  const { markRead, markAllRead } = useNotificationActions();
  const { data: prefs } = useOrderAlertPreferences();
  const updatePrefs = useUpdateOrderAlertPreferences();

  const native = isNativeApp();
  const pushSupported = native || isPushSupported();
  const iosNeedsInstall = !native && !pushSupported && isIosNonStandalone();
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [providerConfigured, setProviderConfigured] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTesting, setPushTesting] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const hasUnreadNewOrder = useMemo(
    () => notifications.some((n) => !n.read && n.type === 'new_order'),
    [notifications],
  );
  const recent = useMemo(() => notifications.slice(0, 25), [notifications]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxW = Math.max(240, vw - margin * 2);
    const width = vw < 640 ? maxW : Math.min(384, maxW);
    const left = Math.max(margin, Math.min(rect.right - width, vw - width - margin));
    const top = Math.min(rect.bottom + 8, vh - 160);
    const maxHeight = Math.max(240, vh - top - margin);
    setPanelPos({ top, left, width, maxHeight });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPanelPos(null);
      return;
    }
    updatePosition();
    window.addEventListener('resize', updatePosition, { passive: true });
    window.addEventListener('scroll', updatePosition, { passive: true });
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        !containerRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || view !== 'settings' || !pushSupported) return;
    let active = true;
    const loadPushState = () => {
      setPushLoading(true);
      const task = native
        ? Promise.all([fetchPushStatus(), getNativePushPermissionState()]).then(
            ([status, perm]) => {
              if (!active) return;
              const storedToken = getStoredNativePushToken();
              setProviderConfigured(Boolean(status.fcm_configured));
              setPermissionDenied(perm === 'denied');
              setPushSubscribed(
                Boolean(storedToken) && Boolean(status.native_subscribed) && perm === 'granted',
              );
            },
          )
        : Promise.all([fetchPushStatus(), getBrowserPushSubscription()]).then(
            ([status, sub]) => {
              if (!active) return;
              setProviderConfigured(status.vapid_configured);
              setPermissionDenied(false);
              setPushSubscribed(Boolean(sub) && status.subscribed);
            },
          );
      void task
        .catch(() => {})
        .finally(() => {
          if (active) setPushLoading(false);
        });
    };

    setPushFeedback(null);
    loadPushState();

    if (native) {
      const onChange = () => loadPushState();
      window.addEventListener(NATIVE_PUSH_CHANGED_EVENT, onChange);
      return () => {
        active = false;
        window.removeEventListener(NATIVE_PUSH_CHANGED_EVENT, onChange);
      };
    }

    return () => {
      active = false;
    };
  }, [open, view, pushSupported, native]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setNotificationSoundEnabled(next);
    setSoundEnabled(next);
    if (next) playChime(true);
  };

  const handleItemClick = (item: AppNotification) => {
    if (!item.read) {
      markRead.mutate(item.id);
    }
    setOpen(false);
    const url = extractActionUrl(item.action);
    navigate(url ?? '/account/notifications');
  };

  const handlePrefChange = (patch: Partial<{ enabled: boolean; online_orders: boolean; pos_orders: boolean; station_filter: 'smart' | 'all' }>) => {
    setPushFeedback(null);
    updatePrefs.mutate(patch, {
      onError: (err) => setPushFeedback({ tone: 'red', text: errorMessage(err) }),
    });
  };

  const handleTogglePush = async () => {
    setPushFeedback(null);
    setPushBusy(true);
    try {
      if (native) {
        if (pushSubscribed) {
          await disableNativePush();
          setPushSubscribed(false);
          setPushFeedback({ tone: 'green', text: 'Push alerts turned off for this device.' });
        } else {
          await enableNativePush();
          setPushSubscribed(true);
          setPermissionDenied(false);
          setPushFeedback({ tone: 'green', text: 'Push alerts enabled on this device.' });
        }
      } else if (pushSubscribed) {
        await unsubscribeFromWebPush();
        setPushSubscribed(false);
        setPushFeedback({ tone: 'green', text: 'Push alerts turned off for this device.' });
      } else {
        await subscribeToWebPush();
        setPushSubscribed(true);
        setPushFeedback({ tone: 'green', text: 'Push alerts enabled on this device.' });
      }
    } catch (err) {
      setPushFeedback({
        tone: 'red',
        text: err instanceof Error && !('response' in err) ? err.message : errorMessage(err),
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushFeedback(null);
    setPushTesting(true);
    try {
      const stats = await sendTestPush(native ? 'native' : 'web');
      if (stats.sent > 0) {
        setPushFeedback({ tone: 'green', text: `Test sent to ${stats.sent} device${stats.sent === 1 ? '' : 's'}.` });
      } else {
        setPushFeedback({
          tone: 'red',
          text: native
            ? 'Could not deliver test alert to this device.'
            : 'Could not deliver test alert to this browser.',
        });
      }
    } catch (err) {
      setPushFeedback({ tone: 'red', text: errorMessage(err) });
    } finally {
      setPushTesting(false);
    }
  };

  const isDark = variant === 'dark';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={unreadCount > 0 ? `Order alerts (${unreadCount} unread)` : 'Order alerts'}
        className={cn(
          'relative inline-flex items-center justify-center rounded-full border transition-colors',
          isDark
            ? 'size-8 border-white/15 text-white/85 hover:bg-white/10 hover:text-white md:size-9'
            : 'size-9 border-ink-200 text-brand-black hover:bg-ink-50',
          open && (isDark ? 'bg-white/15 text-white' : 'bg-leaf-50 border-brand-green/40 text-brand-green-dark'),
        )}
      >
        {hasUnreadNewOrder && (
          <span className="pointer-events-none absolute -top-0.5 -right-0.5 size-3 rounded-full bg-brand-green opacity-75 animate-ping" aria-hidden />
        )}
        <Bell className="size-4" aria-hidden />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand-green px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-white/90">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open &&
        panelPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={view === 'settings' ? 'Order alert settings' : 'Order alerts'}
            style={{
              top: panelPos.top,
              left: panelPos.left,
              width: panelPos.width,
              maxHeight: panelPos.maxHeight,
            }}
            className="fixed z-50 flex animate-fade-up flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white text-brand-black shadow-lift"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-ink-100 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate font-display text-sm font-bold text-brand-black">
                {view === 'settings' ? 'Alert Settings' : 'Order Alerts'}
              </p>
              {view === 'list' && unreadCount > 0 && (
                <span className="rounded-full bg-leaf-50 px-2 py-0.5 text-[10px] font-bold text-brand-green-dark tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {view === 'list' && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllRead.mutate()}
                  disabled={markAllRead.isPending}
                  title="Mark all as read"
                  className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-brand-green-dark hover:bg-leaf-50 disabled:opacity-50"
                >
                  <CheckCheck className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Read all</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleSound}
                title={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
                aria-label={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
                className={cn(
                  'flex size-7 items-center justify-center rounded-full transition-colors',
                  soundEnabled ? 'text-brand-green-dark hover:bg-leaf-50' : 'text-ink-400 hover:bg-ink-100',
                )}
              >
                {soundEnabled ? <Volume2 className="size-3.5" aria-hidden /> : <VolumeX className="size-3.5" aria-hidden />}
              </button>
              <button
                type="button"
                onClick={() => setView((v) => (v === 'settings' ? 'list' : 'settings'))}
                title={view === 'settings' ? 'Back to alerts' : 'Alert preferences'}
                aria-label={view === 'settings' ? 'Back to alerts' : 'Alert preferences'}
                className={cn(
                  'flex size-7 items-center justify-center rounded-full transition-colors',
                  view === 'settings'
                    ? 'bg-brand-green-dark text-white'
                    : 'text-ink-600 hover:bg-ink-100',
                )}
              >
                <SlidersHorizontal className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>

          {view === 'list' ? (
            <>
              <div className="min-h-0 flex-1 max-h-80 overflow-y-auto divide-y divide-ink-100">
                {recent.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                    <span className="flex size-10 items-center justify-center rounded-full bg-ink-50 text-ink-400">
                      <Bell className="size-5" aria-hidden />
                    </span>
                    <p className="mt-2.5 text-sm font-semibold text-brand-black">All caught up</p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      Incoming order alerts will show up here automatically.
                    </p>
                  </div>
                ) : (
                  recent.map((item) => {
                    const isNewOrder = item.type === 'new_order';
                    const source = typeof item.data?.source === 'string' ? item.data.source : null;
                    const Icon = isNewOrder ? (source === 'pos' ? ShoppingBag : Receipt) : Bell;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className={cn(
                          'flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-ink-50',
                          !item.read && 'bg-leaf-50/55',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl',
                            !item.read
                              ? 'bg-brand-green text-white'
                              : 'bg-ink-100 text-ink-500',
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className={cn('truncate text-xs font-bold', item.read ? 'text-ink-700' : 'text-brand-black')}>
                              {item.title}
                            </p>
                            {!item.read && (
                              <span className="mt-1 size-2 shrink-0 rounded-full bg-brand-green" aria-label="Unread" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-600">{item.message}</p>
                          <div className="mt-1 flex items-center gap-1.5">
                            {source && (
                              <span
                                className={cn(
                                  'rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                                  source === 'pos'
                                    ? 'bg-ink-100 text-ink-700'
                                    : 'bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/20',
                                )}
                              >
                                {source === 'pos' ? 'POS' : 'Online'}
                              </span>
                            )}
                            <span className="text-[10px] font-medium text-ink-400">
                              {relativeTime(item.createdAt)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between border-t border-ink-100 bg-ink-50/60 px-3.5 py-2">
                <button
                  type="button"
                  onClick={() => setView('settings')}
                  className="text-[11px] font-semibold text-ink-600 hover:text-brand-green-dark"
                >
                  Preferences & push
                </button>
                <Link
                  to="/account/notifications"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-green-dark hover:underline"
                >
                  View all <ArrowRight className="size-3" aria-hidden />
                </Link>
              </div>
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-3.5">
              {/* Server-backed order alert preferences */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-brand-black">Receive Order Alerts</p>
                    <p className="text-[11px] text-ink-500">Pause alerts when off-duty</p>
                  </div>
                  <ToggleSwitch
                    label="Receive order alerts"
                    checked={prefs?.enabled ?? true}
                    disabled={!prefs || updatePrefs.isPending}
                    onChange={(enabled) => handlePrefChange({ enabled })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-ink-100 pt-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-brand-black">Online, Delivery & Take-Out</p>
                    <p className="text-[11px] text-ink-500">Orders submitted via storefront</p>
                  </div>
                  <ToggleSwitch
                    label="Online order alerts"
                    checked={prefs?.online_orders ?? true}
                    disabled={!prefs || !prefs.enabled || updatePrefs.isPending}
                    onChange={(online_orders) => handlePrefChange({ online_orders })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-ink-100 pt-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-brand-black">POS Walk-In Orders</p>
                    <p className="text-[11px] text-ink-500">Orders rung up at the counter</p>
                  </div>
                  <ToggleSwitch
                    label="POS walk-in order alerts"
                    checked={prefs?.pos_orders ?? false}
                    disabled={!prefs || !prefs.enabled || updatePrefs.isPending}
                    onChange={(pos_orders) => handlePrefChange({ pos_orders })}
                  />
                </div>

                {prefs?.show_station_filter && (
                  <div className="space-y-1.5 border-t border-ink-100 pt-2.5">
                    <p className="text-xs font-semibold text-brand-black">Station Routing</p>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-ink-50 p-1">
                      {(
                        [
                          { id: 'smart', label: 'Smart by role' },
                          { id: 'all', label: 'All orders' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!prefs.enabled || updatePrefs.isPending}
                          onClick={() => handlePrefChange({ station_filter: opt.id })}
                          className={cn(
                            'rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50',
                            prefs.station_filter === opt.id
                              ? 'bg-brand-green-dark text-white shadow-xs'
                              : 'text-ink-600 hover:text-brand-black',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 border-t border-ink-100 pt-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-brand-black">In-App Chime</p>
                    <p className="text-[11px] text-ink-500">Play sound on this browser</p>
                  </div>
                  <ToggleSwitch
                    label="In-app chime sound"
                    checked={soundEnabled}
                    onChange={handleToggleSound}
                  />
                </div>
              </div>

              {/* Device Push Controls */}
              <div className="rounded-xl border border-ink-100 bg-ink-50/70 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 text-brand-green-dark">
                      {pushSubscribed ? <Bell className="size-3.5" aria-hidden /> : <BellOff className="size-3.5 text-ink-500" aria-hidden />}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-brand-black">Device Push Alerts</p>
                      <p className="text-[11px] leading-snug text-ink-500">
                        {iosNeedsInstall
                          ? 'On iOS, tap Share → Add to Home Screen first.'
                          : !pushSupported
                            ? 'Not supported in this browser.'
                            : !providerConfigured
                              ? native
                                ? 'Android push (FCM) not configured.'
                                : 'VAPID keys not configured.'
                              : native && permissionDenied
                                ? 'Notification permission blocked in Android Settings.'
                                : pushSubscribed
                                  ? native
                                    ? 'Active even when the app is closed.'
                                    : 'Active when tab is closed.'
                                  : 'Get alerts even when screen is locked.'}
                      </p>
                    </div>
                  </div>
                </div>

                {pushSupported && providerConfigured && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pushLoading || pushBusy || pushTesting}
                      onClick={() => void handleTogglePush()}
                      className={cn(
                        'inline-flex h-7 flex-1 items-center justify-center rounded-full px-3 text-[11px] font-semibold transition-colors disabled:opacity-50',
                        pushSubscribed
                          ? 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-100'
                          : 'bg-brand-green-dark text-white hover:bg-brand-green',
                      )}
                    >
                      {pushBusy ? 'Updating...' : pushSubscribed ? 'Disable Push' : 'Enable Push'}
                    </button>
                    {pushSubscribed && (
                      <button
                        type="button"
                        disabled={pushBusy || pushTesting}
                        onClick={() => void handleTestPush()}
                        className="inline-flex h-7 items-center justify-center rounded-full border border-ink-200 bg-white px-3 text-[11px] font-semibold text-ink-700 hover:bg-ink-100 disabled:opacity-50"
                      >
                        {pushTesting ? 'Sending...' : 'Test'}
                      </button>
                    )}
                  </div>
                )}

                {pushFeedback && (
                  <p
                    role="status"
                    className={cn(
                      'mt-2 text-[11px] font-medium',
                      pushFeedback.tone === 'green' ? 'text-brand-green-dark' : 'text-red-600',
                    )}
                  >
                    {pushFeedback.text}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setView('list')}
                className="w-full rounded-full border border-ink-200 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"
              >
                Back to alerts
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
