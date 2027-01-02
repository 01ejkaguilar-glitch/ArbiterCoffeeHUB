import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Bell, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/lib/customerQueries';
import { MANAGER_ROLES, canAccessFeature } from '@/lib/auth';
import { NATIVE_PUSH_RECEIVED_EVENT, type NativePushReceivedDetail } from '@/lib/nativePush';
import { navigateApp } from '@/lib/navigation';
import { createEchoClient, isRealtimeConfigured } from '@/lib/realtime';
import { setRealtimeConnected } from '@/lib/realtimeState';
import type { AppNotification } from '@/types/api';
import { playChime } from '@/lib/utils';

interface LiveToast {
  id: number;
  title: string;
  body: string;
  tone: 'info' | 'warning';
  actionUrl?: string;
  actionLabel?: string;
}

type BadgingNavigator = Navigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

function extractAction(action: AppNotification['action']): { url?: string; label?: string } {
  if (!action) return {};
  if (typeof action === 'string') return { url: action };
  return {
    url: typeof action.url === 'string' && action.url.trim() ? action.url : undefined,
    label: typeof action.label === 'string' && action.label.trim() ? action.label : undefined,
  };
}

interface RealtimeContextValue {
  connected: boolean;
  configured: boolean;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  connected: false,
  configured: isRealtimeConfigured(),
});

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, token, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<LiveToast | null>(null);
  const lastChimeAtRef = useRef(0);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const recentAlertKeysRef = useRef<Map<string, number>>(new Map());

  const { data: polledNotifications, isFetched: notificationsFetched } = useNotifications();

  const pushToast = useCallback(
    (
      title: string,
      body: string,
      tone: 'info' | 'warning' = 'info',
      actionUrl?: string,
      actionLabel?: string,
      durationMs = 5000,
    ) => {
      const id = Date.now();
      setToast({ id, title, body, tone, actionUrl, actionLabel });
      window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, durationMs);
    },
    [],
  );

  const ringBell = useCallback(() => {
    const now = Date.now();
    if (now - lastChimeAtRef.current < 2000) return;
    lastChimeAtRef.current = now;
    playChime();
  }, []);

  const shouldShowAlert = useCallback((key?: string): boolean => {
    const now = Date.now();
    for (const [existingKey, ts] of recentAlertKeysRef.current.entries()) {
      if (now - ts > 5000) recentAlertKeysRef.current.delete(existingKey);
    }
    if (!key) return true;
    if (recentAlertKeysRef.current.has(key)) return false;
    recentAlertKeysRef.current.set(key, now);
    return true;
  }, []);

  // Listen for Service Worker push broadcasts while the app is open
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'ARBITER_PUSH_RECEIVED') return;
      const payload = (event.data.payload ?? {}) as { title?: string; body?: string; url?: string; tag?: string };
      const dedupeKey = payload.tag || `${payload.title ?? ''}:${payload.body ?? ''}`;
      if (shouldShowAlert(dedupeKey)) {
        ringBell();
        pushToast(
          payload.title ?? 'Arbiter Coffee Shop',
          payload.body ?? 'You have a new update.',
          'info',
          typeof payload.url === 'string' ? payload.url : undefined,
          'Open',
          7000,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['customer', 'notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
      void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [pushToast, queryClient, ringBell, shouldShowAlert]);

  // Listen for native FCM foreground pushes (deduplicated against Pusher/polling)
  useEffect(() => {
    const onNativePush = (event: Event) => {
      const payload = (event as CustomEvent<NativePushReceivedDetail>).detail;
      if (!payload) return;
      const dedupeKey = payload.tag || `${payload.title}:${payload.body}`;
      if (shouldShowAlert(dedupeKey)) {
        ringBell();
        pushToast(
          payload.title,
          payload.body,
          'info',
          payload.url,
          'Open',
          7000,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['customer', 'notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
      void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
    };
    window.addEventListener(NATIVE_PUSH_RECEIVED_EVENT, onNativePush);
    return () => window.removeEventListener(NATIVE_PUSH_RECEIVED_EVENT, onNativePush);
  }, [pushToast, queryClient, ringBell, shouldShowAlert]);

  // Ring bell & show toast when foreground polling detects newly arrived unread notifications
  useEffect(() => {
    if (!isAuthenticated) {
      seenNotifIdsRef.current = null;
      return;
    }
    if (!notificationsFetched || !polledNotifications) return;

    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = new Set(polledNotifications.map((n) => n.id));
      return;
    }

    const unseenUnread = polledNotifications.filter((n) => !seenNotifIdsRef.current!.has(n.id) && !n.read);
    for (const n of polledNotifications) {
      seenNotifIdsRef.current.add(n.id);
    }

    if (unseenUnread.length > 0) {
      const newest = unseenUnread[0];
      const action = extractAction(newest.action);
      const hasNewOrder = unseenUnread.some((n) => n.type === 'new_order');
      if (hasNewOrder) {
        void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
        void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
        void queryClient.invalidateQueries({ queryKey: ['staff', 'kitchen'] });
      }
      const dedupeKey = `${newest.title}:${newest.message}`;
      if (shouldShowAlert(dedupeKey)) {
        ringBell();
        pushToast(
          newest.title,
          newest.message,
          'info',
          action.url,
          action.label ?? (hasNewOrder ? 'Open Orders' : 'View'),
          hasNewOrder ? 7000 : 5000,
        );
      }
    }
  }, [isAuthenticated, notificationsFetched, polledNotifications, pushToast, queryClient, ringBell, shouldShowAlert]);

  // Sync unread notification count to the OS/PWA app icon badge when supported
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as BadgingNavigator;
    const unreadCount = isAuthenticated && polledNotifications
      ? polledNotifications.filter((n) => !n.read).length
      : 0;
    try {
      if (unreadCount > 0 && typeof nav.setAppBadge === 'function') {
        void nav.setAppBadge(unreadCount).catch(() => {});
      } else if (typeof nav.clearAppBadge === 'function') {
        void nav.clearAppBadge().catch(() => {});
      }
    } catch {
      // Badging API unsupported or blocked in current context
    }
  }, [isAuthenticated, polledNotifications]);

  const userId = user?.id ?? null;
  const canBaristaQueue = Boolean(
    user && canAccessFeature(user, ['use barista queue'], ['barista', 'admin', 'super-admin']),
  );
  const canKitchenKds = Boolean(
    user && canAccessFeature(user, ['use kitchen kds'], ['kitchen-staff', 'admin', 'super-admin']),
  );
  const canInventoryAlerts = Boolean(
    user && canAccessFeature(user, ['manage inventory', 'view employees', 'manage employees'], MANAGER_ROLES),
  );

  useEffect(() => {
    if (!isAuthenticated || !userId || !token) {
      setConnected(false);
      setRealtimeConnected(false);
      return;
    }

    let cancelled = false;
    let activeEcho: Awaited<ReturnType<typeof createEchoClient>> = null;

    void createEchoClient(token).then((echo) => {
      if (cancelled || !echo) {
        echo?.disconnect();
        if (!cancelled) {
          setConnected(false);
          setRealtimeConnected(false);
        }
        return;
      }

      activeEcho = echo;

      const pusherConn = (echo.connector as { pusher?: { connection?: { bind: (e: string, cb: () => void) => void } } }).pusher?.connection;
      pusherConn?.bind('connected', () => {
        setConnected(true);
        setRealtimeConnected(true);
      });
      pusherConn?.bind('disconnected', () => {
        setConnected(false);
        setRealtimeConnected(false);
      });
      pusherConn?.bind('unavailable', () => {
        setConnected(false);
        setRealtimeConnected(false);
      });

      // Customer private order & notification channels
      echo
        .private(`user-orders-${userId}`)
        .listen('.order.status.updated', (e: { order_number?: string; new_status?: string }) => {
          void queryClient.invalidateQueries({ queryKey: ['orders'] });
          void queryClient.invalidateQueries({ queryKey: ['customer', 'dashboard'] });
          pushToast('Order Updated', `${e.order_number ?? 'Your order'} is now ${e.new_status ?? 'updated'}.`);
        })
        .listen('.order.created', (e: { order_number?: string }) => {
          void queryClient.invalidateQueries({ queryKey: ['orders'] });
          if (e.order_number) {
            pushToast('Order Placed', `Order ${e.order_number} received.`);
          }
        });

      echo.private(`user-notifications-${userId}`).listen('.Illuminate\\Notifications\\Events\\BroadcastNotificationCreated', () => {
        void queryClient.invalidateQueries({ queryKey: ['customer', 'notifications'] });
      });

      // Barista queue channel
      if (canBaristaQueue) {
        echo
          .private('barista-orders')
          .listen('.order.created', (e: { order_number?: string }) => {
            playChime();
            void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
            void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
            pushToast('New Order', `${e.order_number ?? 'Walk-in/Online order'} added to barista queue.`);
          })
          .listen('.order.status.updated', () => {
            void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
            void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
          });
      }

      // Kitchen queue channel
      if (canKitchenKds) {
        echo
          .private('kitchen-orders')
          .listen('.order.created', () => {
            playChime();
            void queryClient.invalidateQueries({ queryKey: ['staff', 'kitchen'] });
          })
          .listen('.order.status.updated', () => {
            void queryClient.invalidateQueries({ queryKey: ['staff', 'kitchen'] });
          });
      }

      // Manager / Admin inventory alerts
      if (canInventoryAlerts) {
        echo.private('inventory-alerts').listen('.inventory.low-stock', (e: { item_name?: string; current_stock?: number }) => {
          void queryClient.invalidateQueries({ queryKey: ['manage', 'inventory'] });
          pushToast(
            'Low Stock Alert',
            `${e.item_name ?? 'An item'} is low (${e.current_stock ?? 0} remaining).`,
            'warning',
          );
        });
      }
    });

    return () => {
      cancelled = true;
      activeEcho?.disconnect();
      setConnected(false);
      setRealtimeConnected(false);
    };
  }, [isAuthenticated, userId, token, canBaristaQueue, canKitchenKds, canInventoryAlerts, queryClient, pushToast]);

  return (
    <RealtimeContext.Provider value={{ connected, configured: isRealtimeConfigured() }}>
      {children}
      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-20 z-50 flex w-80 max-w-[calc(100vw-2rem)] animate-fade-up items-start gap-3 rounded-2xl bg-brand-black p-4 text-white shadow-lift ring-1 ring-white/15 lg:bottom-6"
        >
          {toast.tone === 'warning' ? (
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-400" aria-hidden />
          ) : (
            <Bell className="mt-0.5 size-5 shrink-0 text-brand-green" aria-hidden />
          )}
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{toast.title}</p>
            <p className="mt-0.5 text-white/75">{toast.body}</p>
            {toast.actionUrl && (
              <button
                type="button"
                onClick={() => {
                  const target = toast.actionUrl!;
                  setToast(null);
                  navigateApp(target);
                }}
                className="mt-2 inline-flex items-center gap-1 rounded-full bg-brand-green px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-brand-green-dark"
              >
                {toast.actionLabel ?? 'Open'}
                <ArrowRight className="size-3" aria-hidden />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded-full p-1 text-white/60 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}
