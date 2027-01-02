import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  Boxes,
  CalendarDays,
  ClipboardCheck,
  Coffee,
  Crown,
  ExternalLink,
  FileSpreadsheet,
  Inbox,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  ShieldCheck,
  ShoppingBag,
  UserCog,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { ConsoleNotificationBell } from '@/components/layout/ConsoleNotificationBell';
import { CompanyGuideDrawer } from '@/components/staff/CompanyGuideDrawer';
import { Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useRealtime } from '@/context/RealtimeContext';
import { ADMIN_ROLES, MANAGER_ROLES, SUPER_ADMIN_ROLES, canAccessFeature, hasAnyRole } from '@/lib/auth';
import { cn } from '@/lib/utils';

type SidebarLink = {
  to: string;
  label: string;
  pageTitle: string;
  Icon: typeof LayoutDashboard;
  end?: boolean;
  permissions: readonly string[];
  fallbackRoles: readonly string[];
};

const WORKFORCE_LINKS: SidebarLink[] = [
  { to: '/manage/workforce', label: 'Overview', pageTitle: 'Team & Operations Overview', Icon: LayoutDashboard, end: true, permissions: ['view employees', 'manage employees'], fallbackRoles: MANAGER_ROLES },
  { to: '/manage/workforce/shifts', label: 'Shift Scheduler', pageTitle: 'Weekly Shift Scheduler', Icon: CalendarDays, permissions: ['view employees', 'manage employees'], fallbackRoles: MANAGER_ROLES },
  { to: '/manage/workforce/team', label: 'Team & Approvals', pageTitle: 'Team, Attendance & Approvals', Icon: Users, permissions: ['view employees', 'manage employees'], fallbackRoles: MANAGER_ROLES },
  { to: '/manage/workforce/inventory', label: 'Inventory', pageTitle: 'Inventory & Stock Alerts', Icon: Boxes, permissions: ['manage inventory', 'view employees', 'manage employees'], fallbackRoles: MANAGER_ROLES },
];

const ADMIN_LINKS: SidebarLink[] = [
  { to: '/manage/admin', label: 'Analytics', pageTitle: 'Sales & Performance Analytics', Icon: BarChart3, end: true, permissions: ['view analytics'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/orders', label: 'Orders', pageTitle: 'Orders Management', Icon: ShoppingBag, permissions: ['view orders', 'manage orders'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/users', label: 'Users', pageTitle: 'Users & Roles', Icon: UserCog, permissions: ['view customers', 'manage customers'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/arbiter-pass', label: 'Arbiter Pass', pageTitle: 'Arbiter Pass VIP Membership', Icon: Crown, permissions: ['manage customers'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/inbox', label: 'Inbox', pageTitle: 'Customer Inbox', Icon: Inbox, permissions: ['manage inbox'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/catalog', label: 'Catalog CRUD', pageTitle: 'Menu, Categories & Coffee Beans', Icon: ClipboardCheck, permissions: ['manage products'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/announcements', label: 'Announcements', pageTitle: 'Announcements & Updates', Icon: Megaphone, permissions: ['manage announcements'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/reports', label: 'Reports & CSV', pageTitle: 'Operational Reports & Export', Icon: FileSpreadsheet, permissions: ['view analytics'], fallbackRoles: ADMIN_ROLES },
  { to: '/manage/admin/settings', label: 'System Settings', pageTitle: 'Business Info & System Settings', Icon: Settings, permissions: ['manage settings'], fallbackRoles: ADMIN_ROLES },
];

function resolvePageMeta(pathname: string, isAdmin: boolean): { section: string; title: string } {
  const adminMatch = [...ADMIN_LINKS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((l) => (l.end ? pathname === l.to : pathname.startsWith(l.to)));
  if (adminMatch) {
    return { section: 'Admin Console', title: adminMatch.pageTitle };
  }

  const wfMatch = [...WORKFORCE_LINKS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((l) => (l.end ? pathname === l.to : pathname.startsWith(l.to)));
  if (wfMatch) {
    return { section: 'Workforce Manager', title: wfMatch.pageTitle };
  }

  return { section: isAdmin ? 'Admin & Workforce' : 'Workforce Manager', title: 'Dashboard' };
}

function ManageFallback() {
  return (
    <div className="space-y-4 p-6">
      <Skeleton className="h-24 rounded-3xl" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-44 rounded-3xl" />
      </div>
    </div>
  );
}

export function ManagementLayout() {
  const { user, logout } = useAuth();
  const { connected, configured } = useRealtime();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const isSuperAdmin = hasAnyRole(user, SUPER_ADMIN_ROLES);
  const visibleWorkforceLinks = WORKFORCE_LINKS.filter((l) => canAccessFeature(user, l.permissions, l.fallbackRoles));
  const visibleAdminLinks = ADMIN_LINKS.filter((l) => canAccessFeature(user, l.permissions, l.fallbackRoles));
  const activeMeta = resolvePageMeta(pathname, visibleAdminLinks.length > 0);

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
    <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3 lg:space-y-3.5 lg:py-3.5">
      {visibleWorkforceLinks.length > 0 && (
        <div>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-green">Workforce</p>
          <nav aria-label="Workforce management" className="mt-1 space-y-0.5">
            {visibleWorkforceLinks.map(({ to, label, Icon, end }) => (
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
                <Icon className="size-4 shrink-0" aria-hidden /> {label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}

      {visibleAdminLinks.length > 0 && (
        <div>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-green">Admin Console</p>
          <nav aria-label="Admin management" className="mt-1 space-y-0.5">
            {visibleAdminLinks.map(({ to, label, Icon, end }) => (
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
                <Icon className="size-4 shrink-0" aria-hidden /> {label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
    </div>
  );

  const renderSidebarFooter = (onNavigate?: () => void) => (
    <div className="shrink-0 space-y-2 border-t border-white/10 p-3 text-xs">
      <div className="flex items-center gap-2 text-white/65">
        <Wifi className={cn('size-3.5', connected ? 'text-brand-green' : 'text-white/40')} aria-hidden />
        <span>{configured ? (connected ? 'Reverb Live' : 'Reconnecting...') : 'Polling Mode'}</span>
      </div>
      <div className="flex gap-2 pt-1">
        {isSuperAdmin && (
          <Link to="/system" onClick={onNavigate} className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-full bg-brand-green/20 font-semibold text-leaf-100 hover:bg-brand-green/30">
            <ShieldCheck className="size-3.5" /> System
          </Link>
        )}
        <Link to="/staff" onClick={onNavigate} className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-full bg-white/10 font-semibold text-white hover:bg-white/20">
          <Coffee className="size-3.5" /> Staff
        </Link>
        <Link to="/" onClick={onNavigate} className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-full bg-white/10 font-semibold text-white hover:bg-white/20">
          <ExternalLink className="size-3.5" /> Site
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

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-30 border-b border-ink-100 bg-white/95 backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-3 px-3.5 sm:px-6 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="management-mobile-sidebar"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 text-brand-black hover:bg-ink-50 lg:hidden"
              >
                <Menu className="size-4.5" aria-hidden />
              </button>
              <div className="shrink-0 lg:hidden">
                <Logo showText={false} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-green sm:text-xs">
                  {activeMeta.section}
                </p>
                <h1 className="truncate font-display text-base font-bold leading-tight text-brand-black sm:text-lg lg:text-xl">
                  {activeMeta.title}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {user?.name && (
                <span className="hidden text-xs font-medium text-ink-500 lg:inline">{user.name}</span>
              )}
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                aria-label="Open Company Guide"
                title="Company Guide & Bar SOP"
                className="inline-flex size-9 items-center justify-center gap-1.5 rounded-full border border-ink-200 text-xs font-semibold text-ink-700 hover:border-brand-green/50 hover:bg-leaf-50 hover:text-brand-green-dark sm:w-auto sm:px-3"
              >
                <BookOpen className="size-4 sm:size-3.5" aria-hidden />
                <span className="hidden sm:inline">Guide</span>
              </button>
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

        <main id="main" className="min-w-0 flex-1 overflow-x-clip p-3 sm:p-6 lg:p-8">
          <Suspense fallback={<ManageFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* Mobile slide-out sidebar drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div
            id="management-mobile-sidebar"
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Management navigation"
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
      <CompanyGuideDrawer open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
