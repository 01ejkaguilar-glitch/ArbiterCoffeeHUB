import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  Briefcase,
  ChevronDown,
  Coffee,
  Crown,
  Download,
  Home,
  Info,
  LayoutDashboard,
  Leaf,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Newspaper,
  Phone,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { OpenStatusBadge } from '@/components/OpenStatus';
import { SocialLinks } from '@/components/SocialLinks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { VipBadge } from '@/components/ui/VipBadge';
import { useContactInfo } from '@/lib/queries';
import { useNotifications } from '@/lib/customerQueries';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { usePwaInstall } from '@/lib/pwaInstall';
import { STAFF_ROLES, SUPER_ADMIN_ROLES, canAccessManagement, defaultManagePath, defaultStaffPath, hasAnyRole } from '@/lib/auth';
import { DEFAULT_CONTACT, toTelHref } from '@/config/brand';
import { cn } from '@/lib/utils';

export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/menu', label: 'Menu' },
  { to: '/beans', label: 'Our Beans' },
  { to: '/about', label: 'About' },
  { to: '/news', label: 'News' },
  { to: '/visit', label: 'Visit Us' },
  { to: '/contact', label: 'Contact' },
];

const NAV_ICONS: Record<string, typeof Home> = {
  '/': Home,
  '/menu': Coffee,
  '/beans': Leaf,
  '/about': Info,
  '/news': Newspaper,
  '/visit': MapPin,
  '/contact': Mail,
};

export function Header({ topBanner }: { topBanner?: ReactNode } = {}) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { isAuthenticated, user, openAuthModal, logout } = useAuth();
  const { cart, openDrawer } = useCart();
  const { canInstall, installed, install } = usePwaInstall();
  const { data: notifications = [] } = useNotifications();
  const unreadCount = notifications.filter((n) => !n.read).length;
  const transparent = pathname === '/' && !scrolled && !open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    const rafId = window.requestAnimationFrame(onScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => {
    setOpen(false);
    setAccountMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [accountMenuOpen]);

  const handleDesktopLogout = async () => {
    setAccountMenuOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <>
      <header className={cn('fixed inset-x-0 top-0', open ? 'z-50' : 'z-40')}>
        {topBanner}
        <div
          className={cn(
            'transition-all duration-300',
            !topBanner && 'pt-safe',
            transparent
              ? 'bg-transparent'
              : 'border-b border-ink-100 bg-white/90 shadow-[0_1px_0_rgb(26_26_26/0.02)] backdrop-blur-xl',
          )}
        >
        <div className="container-page flex h-14 items-center justify-between gap-2 lg:h-20 lg:gap-3 xl:gap-4">
        <div className="shrink-0">
          <Logo variant={transparent ? 'white' : 'color'} />
        </div>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-0.5 xl:gap-1">
            {NAV_LINKS.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) =>
                    cn(
                      'relative inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium transition-colors xl:px-3.5',
                      transparent ? 'text-white/85 hover:text-white' : 'text-ink-700 hover:text-brand-green-dark',
                      isActive && (transparent ? 'text-white' : 'text-brand-green-dark'),
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {l.label}
                      {isActive && (
                        <span className={cn('absolute inset-x-2.5 -bottom-0.5 h-0.5 rounded-full transition-colors xl:inset-x-3', transparent ? 'bg-white' : 'bg-brand-green')} />
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 xl:gap-2">
          <OpenStatusBadge variant={transparent ? 'glass' : 'light'} showDetail={false} className="hidden xl:inline-flex" />

          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open cart (${cart.total_items} items)`}
            className={cn(
              'relative hidden size-10 shrink-0 items-center justify-center rounded-full transition-colors lg:inline-flex',
              transparent ? 'text-white hover:bg-white/10' : 'text-brand-black hover:bg-ink-100',
            )}
          >
            <ShoppingBag className="size-5" aria-hidden />
            {cart.total_items > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-green px-1 text-[11px] font-bold text-white">
                {cart.total_items > 99 ? '99+' : cart.total_items}
              </span>
            )}
          </button>

          {isAuthenticated ? (
            <>
              <NavLink
                to="/account/notifications"
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                className={cn(
                  'relative hidden size-10 shrink-0 items-center justify-center rounded-full transition-colors md:inline-flex',
                  transparent ? 'text-white hover:bg-white/10' : 'text-brand-black hover:bg-ink-100',
                )}
              >
                <Bell className="size-5" aria-hidden />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-green px-1 text-[11px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </NavLink>

              <div ref={accountMenuRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold shadow-soft transition-colors',
                    user?.vip?.is_active && 'ring-1 ring-[#d9b15e]/80',
                    transparent
                      ? 'bg-white text-brand-green-dark hover:bg-leaf-50'
                      : 'bg-brand-green-dark text-white hover:bg-brand-green',
                  )}
                >
                  {user?.vip?.is_active ? (
                    <Crown
                      className={cn('size-4 shrink-0', transparent ? 'text-amber-500' : 'text-[#f3d88e]')}
                      aria-hidden
                    />
                  ) : (
                    <User className="size-4 shrink-0" aria-hidden />
                  )}
                  <span className="max-w-24 truncate">{user?.name.split(' ')[0] ?? 'Account'}</span>
                  <ChevronDown
                    className={cn('size-3.5 shrink-0 transition-transform', accountMenuOpen && 'rotate-180')}
                    aria-hidden
                  />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 animate-fade-up rounded-2xl border border-ink-100 bg-white p-2 text-brand-black shadow-lift"
                  >
                      <div className="border-b border-ink-100 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-bold text-brand-black">{user?.name}</p>
                          {user?.vip?.is_active && <VipBadge size="xs" />}
                        </div>
                        <p className="truncate text-xs text-ink-500">{user?.email}</p>
                        {user?.vip?.is_active && (
                          <p className="mt-1 truncate font-mono text-[10px] font-semibold text-amber-700">
                            {user.vip.pass_number}
                          </p>
                        )}
                      </div>

                      <div className="py-1">
                        <Link
                          to="/account"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 transition-colors hover:bg-leaf-50 hover:text-brand-green-dark"
                        >
                          <User className="size-4 text-brand-green-dark" aria-hidden /> My Account
                        </Link>
                        <Link
                          to="/orders"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 transition-colors hover:bg-leaf-50 hover:text-brand-green-dark"
                        >
                          <Receipt className="size-4 text-brand-green-dark" aria-hidden /> My Orders
                        </Link>
                        <Link
                          to="/account/rewards"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 transition-colors hover:bg-leaf-50 hover:text-brand-green-dark"
                        >
                          <Award className="size-4 text-brand-green-dark" aria-hidden /> Loyalty Card
                        </Link>
                        <Link
                          to="/account/arbiter-pass"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 transition-colors hover:bg-amber-50 hover:text-amber-800"
                        >
                          <span className="flex items-center gap-2.5">
                            <Crown className="size-4 text-amber-600" aria-hidden /> Arbiter Pass
                          </span>
                          {user?.vip?.is_active && <VipBadge size="xs" />}
                        </Link>
                      </div>

                      {(hasAnyRole(user, SUPER_ADMIN_ROLES) || canAccessManagement(user) || hasAnyRole(user, STAFF_ROLES)) && (
                        <div className="border-t border-ink-100 py-1">
                          {hasAnyRole(user, SUPER_ADMIN_ROLES) && (
                            <Link
                              to="/system"
                              role="menuitem"
                              onClick={() => setAccountMenuOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-brand-green-dark transition-colors hover:bg-leaf-50"
                            >
                              <ShieldCheck className="size-4" aria-hidden /> System Admin
                            </Link>
                          )}
                          {canAccessManagement(user) && (
                            <Link
                              to={defaultManagePath(user)}
                              role="menuitem"
                              onClick={() => setAccountMenuOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-brand-green-dark transition-colors hover:bg-leaf-50"
                            >
                              <LayoutDashboard className="size-4" aria-hidden /> Management Console
                            </Link>
                          )}
                          {hasAnyRole(user, STAFF_ROLES) && (
                            <Link
                              to={defaultStaffPath(user)}
                              role="menuitem"
                              onClick={() => setAccountMenuOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-brand-black transition-colors hover:bg-ink-100"
                            >
                              <Briefcase className="size-4" aria-hidden /> Staff Operations
                            </Link>
                          )}
                        </div>
                      )}

                      <div className="border-t border-ink-100 pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleDesktopLogout()}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                        >
                          <LogOut className="size-4" aria-hidden /> Sign Out
                        </button>
                      </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Button type="button" size="sm" variant={transparent ? 'light' : 'primary'} className="hidden whitespace-nowrap md:inline-flex" onClick={() => openAuthModal('login')}>
              Sign In
            </Button>
          )}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className={cn('flex size-9 items-center justify-center rounded-full lg:hidden', transparent ? 'text-white hover:bg-white/10' : 'text-brand-black hover:bg-ink-100')}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        </div>
        </div>
      </header>

      {open && (
        <>
          <div
            onClick={() => setOpen(false)}
            className="fixed inset-0 top-[calc(3.5rem+var(--header-top-offset,env(safe-area-inset-top)))] z-40 bg-brand-black/35 backdrop-blur-[2px] transition-opacity lg:hidden"
            aria-hidden
          />
          <div
            id="mobile-menu"
            className="fixed inset-x-3 top-[calc(4rem+var(--header-top-offset,env(safe-area-inset-top)))] z-40 max-h-[calc(100dvh-5rem-var(--header-top-offset,env(safe-area-inset-top)))] animate-fade-up overflow-y-auto rounded-2xl border border-ink-100 bg-white p-3.5 shadow-lift sm:left-auto sm:right-6 sm:w-[22rem] sm:rounded-3xl sm:p-4 lg:hidden"
          >
              <nav aria-label="Mobile" className="space-y-3">
                {/* Top row: status + compact Call pill */}
                <div className="flex items-center justify-between gap-2">
                  <OpenStatusBadge showDetail={false} />
                  <a
                    href={toTelHref(contact.phone)}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-ink-200 px-3 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-50"
                  >
                    <Phone className="size-3.5" aria-hidden /> Call
                  </a>
                </div>

                {/* 2-column navigation grid */}
                <div className="grid grid-cols-2 gap-1.5">
                  {NAV_LINKS.map((l) => {
                    const Icon = NAV_ICONS[l.to] ?? Home;
                    return (
                      <NavLink
                        key={l.to}
                        to={l.to}
                        end={l.end}
                        onClick={() => setOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
                            isActive
                              ? 'bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/20'
                              : 'text-brand-black hover:bg-ink-50',
                          )
                        }
                      >
                        <Icon className="size-4 shrink-0" aria-hidden />
                        <span className="truncate">{l.label}</span>
                      </NavLink>
                    );
                  })}
                </div>

                {/* Compact Account & Console actions */}
                <div className="space-y-2 border-t border-ink-100 pt-3">
                  {isAuthenticated ? (
                    <div className="space-y-2">
                      {user?.vip?.is_active && (
                        <Link
                          to="/account/arbiter-pass"
                          onClick={() => setOpen(false)}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#d9b15e]/45 bg-[#141914] px-3 py-2 text-white"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#f3d88e]">{user.name}</p>
                            <p className="truncate font-mono text-[10px] text-white/70">{user.vip.pass_number}</p>
                          </div>
                          <VipBadge size="xs" />
                        </Link>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <ButtonLink
                          to="/account"
                          size="sm"
                          className="h-10 w-full justify-center"
                          onClick={() => setOpen(false)}
                        >
                          <User className="size-4 shrink-0" aria-hidden /> Account
                        </ButtonLink>
                        <ButtonLink
                          to="/account/notifications"
                          variant="outline"
                          size="sm"
                          className="h-10 w-full justify-center gap-1.5"
                          onClick={() => setOpen(false)}
                        >
                          <Bell className="size-4 shrink-0" aria-hidden />
                          <span>Alerts</span>
                          {unreadCount > 0 && (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-green px-1 text-[10px] font-bold text-white tabular-nums">
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </ButtonLink>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      className="h-10 w-full justify-center"
                      onClick={() => {
                        setOpen(false);
                        openAuthModal('login');
                      }}
                    >
                      Sign In
                    </Button>
                  )}

                  {(hasAnyRole(user, SUPER_ADMIN_ROLES) || canAccessManagement(user) || hasAnyRole(user, STAFF_ROLES)) && (
                    <div className="space-y-2">
                      {hasAnyRole(user, SUPER_ADMIN_ROLES) && (
                        <ButtonLink
                          to="/system"
                          variant="outline"
                          size="sm"
                          className="h-10 w-full justify-center gap-1.5 border-brand-green/40 bg-leaf-50/70 text-brand-green-dark"
                          onClick={() => setOpen(false)}
                        >
                          <ShieldCheck className="size-4 shrink-0" aria-hidden />
                          <span>System Admin</span>
                        </ButtonLink>
                      )}
                      {(canAccessManagement(user) || hasAnyRole(user, STAFF_ROLES)) && (
                        <div
                          className={cn(
                            'grid gap-2',
                            canAccessManagement(user) && hasAnyRole(user, STAFF_ROLES)
                              ? 'grid-cols-2'
                              : 'grid-cols-1',
                          )}
                        >
                          {canAccessManagement(user) && (
                            <ButtonLink
                              to={defaultManagePath(user)}
                              variant="outline"
                              size="sm"
                              className="h-10 w-full justify-center gap-1.5"
                              onClick={() => setOpen(false)}
                            >
                              <LayoutDashboard className="size-4 shrink-0" aria-hidden />
                              <span>Management</span>
                            </ButtonLink>
                          )}
                          {hasAnyRole(user, STAFF_ROLES) && (
                            <ButtonLink
                              to={defaultStaffPath(user)}
                              variant="secondary"
                              size="sm"
                              className="h-10 w-full justify-center gap-1.5"
                              onClick={() => setOpen(false)}
                            >
                              <Briefcase className="size-4 shrink-0" aria-hidden />
                              <span>Staff Ops</span>
                            </ButtonLink>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Compact footer strip */}
                {canInstall && !installed && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-10 w-full justify-center gap-1.5 border-brand-green/35 text-brand-green-dark hover:bg-leaf-50"
                    onClick={() => {
                      setOpen(false);
                      void install();
                    }}
                  >
                    <Download className="size-4 shrink-0" aria-hidden />
                    <span>Install Arbiter Coffee App</span>
                  </Button>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-ink-100 pt-3">
                  <SocialLinks social={contact.social_media} variant="light" />
                  <span className="truncate text-xs text-ink-500">Follow us</span>
                </div>
              </nav>
          </div>
        </>
      )}
    </>
  );
}
