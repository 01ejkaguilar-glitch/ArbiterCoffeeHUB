import { Award, Bell, Briefcase, Crown, Heart, LayoutDashboard, LogOut, MapPin, Receipt, UserCog } from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/lib/customerQueries';
import { assetUrl } from '@/lib/api';
import { STAFF_ROLES, canAccessManagement, defaultManagePath, defaultStaffPath, hasAnyRole } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { ScrollStrip } from '@/components/ui/ScrollStrip';

const ACCOUNT_LINKS = [
  { to: '/account', label: 'Overview', Icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'Orders', Icon: Receipt },
  { to: '/account/rewards', label: 'Rewards', Icon: Award },
  { to: '/account/arbiter-pass', label: 'Arbiter Pass', Icon: Crown },
  { to: '/account/favorites', label: 'Favorites', Icon: Heart },
  { to: '/account/addresses', label: 'Addresses', Icon: MapPin },
  { to: '/account/profile', label: 'Profile', Icon: UserCog },
  { to: '/account/notifications', label: 'Notifications', Icon: Bell },
];

export function AccountLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { data: notifications = [] } = useNotifications();
  const unreadCount = notifications.filter((n) => !n.read).length;
  const avatar = assetUrl(user?.profile_picture);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="overflow-x-clip bg-ink-50 pt-16 pb-18 lg:pt-28 lg:pb-24">
      <div className="container-page min-w-0">
        {/* Compact Account Hero Header */}
        <div className="mb-3 flex flex-col gap-2.5 rounded-2xl bg-linear-to-br from-brand-green-dark via-brand-green-dark to-brand-green p-3 text-white shadow-soft sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:rounded-3xl sm:p-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/15 font-display text-base font-bold text-white ring-2 ring-white/25 sm:size-14 sm:text-xl">
              {avatar ? (
                <img src={avatar} alt={user?.name ?? 'Profile'} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              ) : (
                (user?.name?.[0] ?? 'A').toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70 sm:text-xs">
                Customer Account
              </p>
              <h1 className="truncate font-display text-lg font-bold leading-tight sm:text-3xl">
                Hello, {user?.name ?? 'Coffee Lover'}
              </h1>
              <p className="truncate text-[11px] text-white/75 sm:text-sm">{user?.email}</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {canAccessManagement(user) && (
              <Link
                to={defaultManagePath(user)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-brand-black px-3 text-[11px] font-semibold text-white transition-colors hover:bg-ink-700 sm:h-9 sm:px-3.5 sm:text-xs"
              >
                Manage
              </Link>
            )}
            {hasAnyRole(user, STAFF_ROLES) && (
              <Link
                to={defaultStaffPath(user)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-[11px] font-semibold text-brand-green-dark transition-colors hover:bg-leaf-50 sm:h-9 sm:px-3.5 sm:text-xs"
              >
                <Briefcase className="size-3.5" aria-hidden /> Staff
              </Link>
            )}
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-white/15 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-white/25 sm:h-9 sm:px-3.5 sm:text-xs"
            >
              <LogOut className="size-3.5" aria-hidden /> Sign Out
            </button>
          </div>
        </div>

        {/* Mobile scrollable tabs */}
        <ScrollStrip as="nav" aria-label="Account sections" fadeFrom="ink-50" className="mb-3 sm:mb-4 lg:hidden" contentClassName="pb-1">
          {ACCOUNT_LINKS.map(({ to, label, Icon, end }) => {
            const showBadge = to === '/account/notifications' && unreadCount > 0;
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors',
                    isActive
                      ? 'bg-brand-green-dark text-white shadow-soft'
                      : 'border border-ink-200 bg-white text-ink-700 hover:border-brand-green-dark',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-3.5" aria-hidden />
                    <span>{label}</span>
                    {showBadge && (
                      <span
                        className={cn(
                          'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums',
                          isActive ? 'bg-white text-brand-green-dark' : 'bg-brand-green text-white',
                        )}
                      >
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </ScrollStrip>

        <div className="grid gap-5 lg:grid-cols-12 lg:gap-8">
          <aside className="hidden lg:col-span-3 lg:block">
            <nav aria-label="Account sidebar" className="sticky top-[calc(7rem+var(--maintenance-banner-height,0px))] space-y-1 rounded-3xl border border-ink-100 bg-white p-3 shadow-soft">
              {ACCOUNT_LINKS.map(({ to, label, Icon, end }) => {
                const showBadge = to === '/account/notifications' && unreadCount > 0;
                return (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-11 items-center justify-between gap-3 rounded-2xl px-4 text-sm font-semibold transition-colors',
                        isActive
                          ? 'bg-leaf-50 text-brand-green-dark'
                          : 'text-ink-700 hover:bg-ink-50',
                      )
                    }
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="size-4 shrink-0" aria-hidden /> {label}
                    </span>
                    {showBadge && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-green px-1.5 text-[10px] font-bold tabular-nums text-white">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </aside>

          <div className="min-w-0 lg:col-span-9">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
