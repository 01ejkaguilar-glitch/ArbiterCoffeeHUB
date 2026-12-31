import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Coffee,
  DatabaseBackup,
  ExternalLink,
  FileLock2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PlugZap,
  ScrollText,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { ConsoleNotificationBell } from '@/components/layout/ConsoleNotificationBell';
import { Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

const SYSTEM_LINKS = [
  { to: '/system', label: 'Health & Metrics', pageTitle: 'System Health & Runtime Metrics', Icon: Activity, end: true },
  { to: '/system/audit', label: 'Audit Log', pageTitle: 'Immutable Activity & Security Audit Log', Icon: ScrollText },
  { to: '/system/sessions', label: 'Active Sessions', pageTitle: 'Global Session & Token Manager', Icon: KeyRound },
  { to: '/system/controls', label: 'Controls & Switches', pageTitle: 'Maintenance & Feature Kill Switches', Icon: SlidersHorizontal },
  { to: '/system/rbac', label: 'Roles & Permissions', pageTitle: 'RBAC Role & Permission Matrix', Icon: Shield },
  { to: '/system/integrations', label: 'Integrations', pageTitle: 'Integrations Status & Test Bench', Icon: PlugZap },
  { to: '/system/diagnostics', label: 'Logs, Jobs & Storage', pageTitle: 'Logs, Failed Jobs & Storage Hygiene', Icon: Terminal },
  { to: '/system/security', label: 'Security & Fraud', pageTitle: 'Security & Fraud Anomaly Center', Icon: ShieldAlert },
  { to: '/system/privacy', label: 'Privacy & View-As', pageTitle: 'RA 10173 Privacy & Audited View-As', Icon: FileLock2 },
  { to: '/system/backups', label: 'Database Backups', pageTitle: 'On-Demand Database Snapshots', Icon: DatabaseBackup },
];

function resolveMeta(pathname: string): { title: string } {
  const match = [...SYSTEM_LINKS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((l) => (l.end ? pathname === l.to : pathname.startsWith(l.to)));
  return { title: match?.pageTitle ?? 'System Administrator Console' };
}

function SystemFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-28 rounded-3xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-28 rounded-3xl" />
        <Skeleton className="h-28 rounded-3xl" />
      </div>
    </div>
  );
}

export function SystemLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const meta = resolveMeta(pathname);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileNavOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const renderSidebarNav = (onNavigate?: () => void) => (
    <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3 lg:py-3.5">
      <div>
        <p className="flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-green">
          <ShieldCheck className="size-3.5" aria-hidden />
          System Control
        </p>
        <nav aria-label="System administration" className="mt-1.5 space-y-0.5">
          {SYSTEM_LINKS.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex h-9.5 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors lg:h-9',
                  isActive ? 'bg-brand-green-dark text-white' : 'text-white/70 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );

  const renderSidebarFooter = (onNavigate?: () => void) => (
    <div className="shrink-0 space-y-2 border-t border-white/10 p-3 text-xs">
      <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
        Switch Workspace
      </p>
      <div className="grid grid-cols-3 gap-1.5">
        <Link
          to="/manage/admin"
          onClick={onNavigate}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-full bg-white/10 font-semibold text-white transition-colors hover:bg-white/20"
        >
          <LayoutDashboard className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">Manage</span>
        </Link>
        <Link
          to="/staff"
          onClick={onNavigate}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-full bg-white/10 font-semibold text-white transition-colors hover:bg-white/20"
        >
          <Coffee className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">Staff</span>
        </Link>
        <Link
          to="/"
          onClick={onNavigate}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-full bg-white/10 font-semibold text-white transition-colors hover:bg-white/20"
        >
          <ExternalLink className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">Site</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-ink-50 text-brand-black">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand-green-dark focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-brand-black text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
          <Logo variant="white" />
        </div>
        {renderSidebarNav()}
        {renderSidebarFooter()}
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-30 border-b border-ink-100 bg-white/95 backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open system navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="system-mobile-sidebar"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 text-brand-black hover:bg-ink-50 lg:hidden"
              >
                <Menu className="size-4.5" aria-hidden />
              </button>
              <div className="shrink-0 lg:hidden">
                <Logo showText={false} />
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1 truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-green sm:text-xs">
                  <ShieldCheck className="size-3 shrink-0" aria-hidden />
                  <span>Super Admin<span className="hidden sm:inline"> · System Console</span></span>
                </p>
                <h1 className="truncate font-display text-sm font-bold leading-tight text-brand-black sm:text-lg lg:text-xl">
                  {meta.title}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {user?.name && (
                <span className="hidden rounded-full bg-leaf-50 px-3 py-1 text-xs font-semibold text-brand-green-dark lg:inline">
                  {user.name}
                </span>
              )}
              <ConsoleNotificationBell variant="light" />
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Sign out"
                className="inline-flex size-9 items-center justify-center gap-1.5 rounded-full border border-ink-200 text-xs font-semibold text-ink-700 hover:border-red-300 hover:text-red-600 sm:w-auto sm:px-3"
              >
                <LogOut className="size-4 sm:size-3.5" aria-hidden />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        <main id="main" className="min-w-0 flex-1 overflow-x-clip p-2.5 sm:p-6 lg:p-8">
          <Suspense fallback={<SystemFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div
            id="system-mobile-sidebar"
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="System administration navigation"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-brand-black/50 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-brand-black text-white shadow-2xl"
            >
              <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
                <Logo variant="white" />
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="flex size-10 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
                >
                  <X className="size-5" />
                </button>
              </div>
              {renderSidebarNav(() => setMobileNavOpen(false))}
              {renderSidebarFooter(() => setMobileNavOpen(false))}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
