import { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BookOpen, ChefHat, Clock, Coffee, ExternalLink, LogOut, MonitorSmartphone, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { ConsoleNotificationBell } from '@/components/layout/ConsoleNotificationBell';
import { CompanyGuideDrawer } from '@/components/staff/CompanyGuideDrawer';
import { Skeleton } from '@/components/ui/primitives';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { useAuth } from '@/context/AuthContext';
import { canAccessFeature, canAccessManagement, defaultManagePath } from '@/lib/auth';
import { postData } from '@/lib/api';
import { flushPosQueue, readPosQueue } from '@/lib/posOfflineQueue';
import { cn } from '@/lib/utils';

export const POS_QUEUE_EVENT = 'arbiter:pos-queue-changed';

const STAFF_TABS: Array<{
  to: string;
  label: string;
  mobileLabel: string;
  Icon: typeof Coffee;
  roles: readonly string[];
  permissions?: readonly string[];
}> = [
  { to: '/staff/barista', label: 'Barista Queue', mobileLabel: 'Barista', Icon: Coffee, roles: ['barista', 'admin', 'super-admin'], permissions: ['use barista queue'] },
  { to: '/staff/pos', label: 'POS', mobileLabel: 'POS', Icon: MonitorSmartphone, roles: ['barista', 'admin', 'super-admin'], permissions: ['use pos'] },
  { to: '/staff/kitchen', label: 'Kitchen KDS', mobileLabel: 'Kitchen', Icon: ChefHat, roles: ['kitchen-staff', 'admin', 'super-admin'], permissions: ['use kitchen kds'] },
  { to: '/staff/me', label: 'My Shift & Tasks', mobileLabel: 'My Shift', Icon: Clock, roles: ['barista', 'kitchen-staff', 'workforce-manager', 'admin', 'super-admin'] },
  { to: '/staff/guide', label: 'Guide', mobileLabel: 'Guide', Icon: BookOpen, roles: ['barista', 'kitchen-staff', 'workforce-manager', 'admin', 'super-admin'] },
];

function StaffFallback() {
  return (
    <div className="container-page space-y-4 py-8">
      <Skeleton className="h-24 rounded-3xl bg-white/10" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-64 rounded-3xl bg-white/10" />
        <Skeleton className="h-64 rounded-3xl bg-white/10" />
        <Skeleton className="h-64 rounded-3xl bg-white/10" />
      </div>
    </div>
  );
}

export function StaffLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [queuedCount, setQueuedCount] = useState(() => readPosQueue().length);
  const [syncing, setSyncing] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const syncQueue = useCallback(async () => {
    if (!navigator.onLine || readPosQueue().length === 0) return;
    setSyncing(true);
    try {
      await flushPosQueue((payload) => postData('/barista/pos/orders', payload));
    } finally {
      setQueuedCount(readPosQueue().length);
      window.dispatchEvent(new Event(POS_QUEUE_EVENT));
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const refreshCount = () => setQueuedCount(readPosQueue().length);
    const onOnline = () => {
      setOnline(true);
      void syncQueue();
    };
    const onOffline = () => setOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(POS_QUEUE_EVENT, refreshCount);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(POS_QUEUE_EVENT, refreshCount);
    };
  }, [syncQueue]);

  const visibleTabs = STAFF_TABS.filter((t) =>
    t.permissions ? canAccessFeature(user, t.permissions, t.roles) : true,
  );

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-brand-black text-white">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand-green-dark focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <header className="pt-safe sticky top-0 z-40 border-b border-white/10 bg-brand-black/95 backdrop-blur-xl">
        <div className="container-page flex h-14 items-center justify-between gap-2 md:h-16 md:gap-3">
          <div className="flex items-center gap-2.5 md:gap-4">
            <div className="sm:hidden">
              <Logo variant="white" showText={false} />
            </div>
            <div className="hidden sm:block">
              <Logo variant="white" />
            </div>
            <span className="rounded-full bg-brand-green-dark/40 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-green sm:text-[11px]">
              Staff Ops
            </span>
          </div>

          <nav aria-label="Staff workspaces" className="no-scrollbar hidden items-center gap-1 overflow-x-auto md:flex">
            {visibleTabs.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-brand-green-dark text-white shadow-soft'
                      : 'text-white/70 hover:bg-white/10 hover:text-white',
                  )
                }
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
            {queuedCount > 0 && (
              <button
                type="button"
                onClick={() => void syncQueue()}
                disabled={!online || syncing}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-amber-500/20 px-2.5 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-400/30 hover:bg-amber-500/30 disabled:opacity-60 md:h-9 md:gap-1.5 md:px-3 md:text-xs"
              >
                <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} aria-hidden />
                {queuedCount}<span className="hidden sm:inline"> queued</span>
              </button>
            )}

            <span
              title={online ? 'Online' : 'Offline'}
              className={cn(
                'inline-flex size-8 items-center justify-center gap-1.5 rounded-full text-xs font-semibold sm:w-auto sm:px-3 md:h-9',
                online ? 'bg-brand-green/20 text-brand-green' : 'bg-red-500/20 text-red-300',
              )}
            >
              {online ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}
              <span className="hidden sm:inline">{online ? 'Online' : 'Offline'}</span>
            </span>

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="Open Quick Company Guide"
              title="Quick Company Guide (stays on current page)"
              className="flex size-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 hover:bg-white/10 hover:text-white md:size-9"
            >
              <BookOpen className="size-3.5 md:size-4" aria-hidden />
            </button>
            <ConsoleNotificationBell variant="dark" />
            {canAccessManagement(user) && (
              <Link
                to={defaultManagePath(user)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-green px-2.5 text-[11px] font-semibold text-white hover:bg-brand-green-dark md:h-9 md:px-3 md:text-xs"
              >
                Manage
              </Link>
            )}
            <Link
              to="/"
              title="Exit to Public Site"
              aria-label="Exit to Public Site"
              className="inline-flex size-8 items-center justify-center gap-1.5 rounded-full border border-white/15 text-xs font-semibold text-white/80 hover:bg-white/10 hover:text-white md:h-9 md:w-auto md:px-3"
            >
              <ExternalLink className="size-3.5" aria-hidden />
              <span className="hidden md:inline">Public Site</span>
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Sign out"
              className="flex size-8 items-center justify-center rounded-full border border-white/15 text-white/80 hover:bg-white/10 hover:text-white md:size-9"
            >
              <LogOut className="size-3.5 md:size-4" />
            </button>
          </div>
        </div>

        {/* Mobile / narrow tablet tab strip */}
        <ScrollStrip
          as="nav"
          aria-label="Staff workspaces mobile"
          fadeFrom="dark"
          className="border-t border-white/10 px-3 py-1.5 md:hidden"
        >
          {visibleTabs.map(({ to, mobileLabel, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
                  isActive ? 'bg-brand-green-dark text-white' : 'bg-white/5 text-white/75',
                )
              }
            >
              <Icon className="size-3.5" aria-hidden />
              {mobileLabel}
            </NavLink>
          ))}
        </ScrollStrip>
      </header>

      <main id="main" className="min-w-0 flex-1 overflow-x-clip">
        <Suspense fallback={<StaffFallback />}>
          <Outlet />
        </Suspense>
      </main>

      <CompanyGuideDrawer open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
