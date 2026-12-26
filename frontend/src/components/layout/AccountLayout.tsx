import { Award, Bell, Briefcase, Heart, LayoutDashboard, LogOut, MapPin, Receipt, UserCog } from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { assetUrl } from '@/lib/api';
import { MANAGER_ROLES, STAFF_ROLES, defaultManagePath, defaultStaffPath, hasAnyRole } from '@/lib/auth';
import { cn } from '@/lib/utils';

const ACCOUNT_LINKS = [
  { to: '/account', label: 'Overview', Icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'Orders', Icon: Receipt },
  { to: '/account/rewards', label: 'Rewards', Icon: Award },
  { to: '/account/favorites', label: 'Favorites', Icon: Heart },
  { to: '/account/addresses', label: 'Addresses', Icon: MapPin },
  { to: '/account/profile', label: 'Profile', Icon: UserCog },
  { to: '/account/notifications', label: 'Notifications', Icon: Bell },
];

export function AccountLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const avatar = assetUrl(user?.profile_picture);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="bg-ink-50 pt-24 pb-24 lg:pt-28">
      <div className="container-page">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-brand-green-dark p-6 text-white shadow-soft sm:p-8">
          <div className="flex items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/15 font-display text-xl font-bold text-white ring-2 ring-white/25 sm:size-16">
              {avatar ? (
                <img src={avatar} alt={user?.name ?? 'Profile'} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              ) : (
                (user?.name?.[0] ?? 'A').toUpperCase()
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">Customer Account</p>
              <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">Hello, {user?.name ?? 'Coffee Lover'}</h1>
              <p className="mt-1 text-sm text-white/75">{user?.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasAnyRole(user, MANAGER_ROLES) && (
              <Link
                to={defaultManagePath(user)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-black px-5 text-sm font-semibold text-white transition-colors hover:bg-ink-700"
              >
                Manage Console
              </Link>
            )}
            {hasAnyRole(user, STAFF_ROLES) && (
              <Link
                to={defaultStaffPath(user)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-brand-green-dark transition-colors hover:bg-leaf-50"
              >
                <Briefcase className="size-4" aria-hidden /> Staff Portal
              </Link>
            )}
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/25"
            >
              <LogOut className="size-4" aria-hidden /> Sign Out
            </button>
          </div>
        </div>

        {/* Mobile scrollable tabs */}
        <nav aria-label="Account sections" className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1 lg:hidden">
          {ACCOUNT_LINKS.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
                  isActive
                    ? 'bg-brand-green-dark text-white shadow-soft'
                    : 'border border-ink-200 bg-white text-ink-700 hover:border-brand-green-dark',
                )
              }
            >
              <Icon className="size-4" aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>

        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <nav aria-label="Account sidebar" className="sticky top-28 space-y-1 rounded-3xl border border-ink-100 bg-white p-3 shadow-soft">
              {ACCOUNT_LINKS.map(({ to, label, Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-2xl px-4 text-sm font-semibold transition-colors',
                      isActive
                        ? 'bg-leaf-50 text-brand-green-dark'
                        : 'text-ink-700 hover:bg-ink-50',
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" aria-hidden /> {label}
                </NavLink>
              ))}
            </nav>
          </aside>

          <div className="lg:col-span-9">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
