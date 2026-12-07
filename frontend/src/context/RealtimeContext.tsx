import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Bell, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { MANAGER_ROLES, hasAnyRole } from '@/lib/auth';
import { createEchoClient, isReverbConfigured } from '@/lib/realtime';
import { playChime } from '@/lib/utils';

interface LiveToast {
  id: number;
  title: string;
  body: string;
  tone: 'info' | 'warning';
}

interface RealtimeContextValue {
  connected: boolean;
  configured: boolean;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  connected: false,
  configured: isReverbConfigured(),
});

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, token, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<LiveToast | null>(null);

  const pushToast = (title: string, body: string, tone: 'info' | 'warning' = 'info') => {
    const id = Date.now();
    setToast({ id, title, body, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 5000);
  };

  useEffect(() => {
    if (!isAuthenticated || !user || !token) {
      setConnected(false);
      return;
    }

    let cancelled = false;
    let activeEcho: Awaited<ReturnType<typeof createEchoClient>> = null;

    void createEchoClient(token).then((echo) => {
      if (cancelled || !echo) {
        echo?.disconnect();
        if (!cancelled) setConnected(false);
        return;
      }

      activeEcho = echo;

      const pusherConn = (echo.connector as { pusher?: { connection?: { bind: (e: string, cb: () => void) => void } } }).pusher?.connection;
      pusherConn?.bind('connected', () => setConnected(true));
      pusherConn?.bind('disconnected', () => setConnected(false));
      pusherConn?.bind('unavailable', () => setConnected(false));

      // Customer private order & notification channels
      echo
        .private(`user-orders-${user.id}`)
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

      echo.private(`user-notifications-${user.id}`).listen('.Illuminate\\Notifications\\Events\\BroadcastNotificationCreated', () => {
        void queryClient.invalidateQueries({ queryKey: ['customer', 'notifications'] });
      });

      // Barista queue channel
      if (hasAnyRole(user, ['barista', 'admin', 'super-admin'])) {
        echo
          .private('barista-orders')
          .listen('.order.created', (e: { order_number?: string }) => {
            playChime();
            void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
            pushToast('New Order', `${e.order_number ?? 'Walk-in/Online order'} added to barista queue.`);
          })
          .listen('.order.status.updated', () => {
            void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
          });
      }

      // Kitchen queue channel
      if (hasAnyRole(user, ['kitchen-staff', 'admin', 'super-admin'])) {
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
      if (hasAnyRole(user, MANAGER_ROLES)) {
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
    };
  }, [isAuthenticated, user, token, queryClient]);

  return (
    <RealtimeContext.Provider value={{ connected, configured: isReverbConfigured() }}>
      {children}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            role="status"
            className="fixed right-4 bottom-20 z-50 flex w-80 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-2xl bg-brand-black p-4 text-white shadow-lift ring-1 ring-white/15 lg:bottom-6"
          >
            {toast.tone === 'warning' ? (
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-400" aria-hidden />
            ) : (
              <Bell className="mt-0.5 size-5 shrink-0 text-brand-green" aria-hidden />
            )}
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{toast.title}</p>
              <p className="mt-0.5 text-white/75">{toast.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-full p-1 text-white/60 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}
