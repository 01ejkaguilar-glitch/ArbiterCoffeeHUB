import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Briefcase,
  Coffee,
  Home,
  Info,
  LayoutDashboard,
  Leaf,
  Mail,
  MapPin,
  Menu,
  Newspaper,
  Phone,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { OpenStatusBadge } from '@/components/OpenStatus';
import { SocialLinks } from '@/components/SocialLinks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useContactInfo } from '@/lib/queries';
import { useNotifications } from '@/lib/customerQueries';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { MANAGER_ROLES, STAFF_ROLES, defaultManagePath, defaultStaffPath, hasAnyRole } from '@/lib/auth';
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

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { isAuthenticated, user, openAuthModal } = useAuth();
  const { cart, openDrawer } = useCart();
  const { data: notifications = [] } = useNotifications();
  const unreadCount = notifications.filter((n) => !n.read).length;
  const transparent = pathname === '/' && !scrolled && !open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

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
      <header
        className={cn(
          'pt-safe fixed inset-x-0 top-0 transition-all duration-300',
          open ? 'z-50' : 'z-40',
          transparent ? 'bg-transparent' : 'border-b border-ink-100 bg-white/90 shadow-[0_1px_0_rgb(26_26_26/0.02)] backdrop-blur-xl',
        )}
      >
      <div className="container-page flex h-16 items-center justify-between gap-4 lg:h-20">
        <Logo variant={transparent ? 'white' : 'color'} />

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) =>
                    cn(
                      'relative rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                      transparent ? 'text-white/85 hover:text-white' : 'text-ink-700 hover:text-brand-green-dark',
                      isActive && (transparent ? 'text-white' : 'text-brand-green-dark'),
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {l.label}
                      {isActive && (
                        <motion.span layoutId="nav-underline" className={cn('absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full', transparent ? 'bg-white' : 'bg-brand-green')} />
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <OpenStatusBadge variant={transparent ? 'glass' : 'light'} showDetail={false} className="hidden xl:inline-flex" />

          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open cart (${cart.total_items} items)`}
            className={cn(
              'relative hidden size-10 items-center justify-center rounded-full transition-colors lg:inline-flex',
              transparent ? 'text-white hover:bg-white/10' : 'text-brand-black hover:bg-ink-100',
            )}
          >
            <ShoppingBag className="size-5" aria-hidden />
            {cart.total_items > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-brand-green px-1 text-[11px] font-bold text-white">
                {cart.total_items > 99 ? '99+' : cart.total_items}
              </span>
            )}
          </button>

          {isAuthenticated ? (
            <>
              {hasAnyRole(user, MANAGER_ROLES) && (
                <ButtonLink
                  to={defaultManagePath(user)}
                  size="sm"
                  variant={transparent ? 'light' : 'outline'}
                  className="hidden md:inline-flex"
                >
                  Manage
                </ButtonLink>
              )}
              {hasAnyRole(user, STAFF_ROLES) && (
                <ButtonLink
                  to={defaultStaffPath(user)}
                  size="sm"
                  variant={transparent ? 'light' : 'outline'}
                  className="hidden md:inline-flex"
                >
                  <Briefcase className="size-4" aria-hidden /> Staff Ops
                </ButtonLink>
              )}
              <NavLink
                to="/account/notifications"
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                className={cn(
                  'relative hidden size-10 items-center justify-center rounded-full transition-colors md:inline-flex',
                  transparent ? 'text-white hover:bg-white/10' : 'text-brand-black hover:bg-ink-100',
                )}
              >
                <Bell className="size-5" aria-hidden />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-brand-green px-1 text-[11px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </NavLink>
              <ButtonLink to="/account" size="sm" variant={transparent ? 'light' : 'primary'} className="hidden md:inline-flex">
                <User className="size-4" aria-hidden />
                <span className="max-w-24 truncate">{user?.name.split(' ')[0] ?? 'Account'}</span>
              </ButtonLink>
            </>
          ) : (
            <Button type="button" size="sm" variant={transparent ? 'light' : 'primary'} className="hidden md:inline-flex" onClick={() => openAuthModal('login')}>
              Sign In
            </Button>
          )}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className={cn('flex size-11 items-center justify-center rounded-full lg:hidden', transparent ? 'text-white hover:bg-white/10' : 'text-brand-black hover:bg-ink-100')}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="mobile-menu-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 top-[calc(4rem+env(safe-area-inset-top))] z-40 bg-brand-black/35 backdrop-blur-[2px] lg:hidden"
              aria-hidden
            />
            <motion.div
              key="mobile-menu-card"
              id="mobile-menu"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="fixed inset-x-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-40 max-h-[calc(100dvh-5.5rem-env(safe-area-inset-top))] overflow-y-auto rounded-3xl border border-ink-100 bg-white p-4 shadow-lift sm:left-auto sm:right-6 sm:w-[22rem] lg:hidden"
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

                  {(hasAnyRole(user, MANAGER_ROLES) || hasAnyRole(user, STAFF_ROLES)) && (
                    <div
                      className={cn(
                        'grid gap-2',
                        hasAnyRole(user, MANAGER_ROLES) && hasAnyRole(user, STAFF_ROLES)
                          ? 'grid-cols-2'
                          : 'grid-cols-1',
                      )}
                    >
                      {hasAnyRole(user, MANAGER_ROLES) && (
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

                {/* Compact footer strip */}
                <div className="flex items-center justify-between gap-2 border-t border-ink-100 pt-3">
                  <SocialLinks social={contact.social_media} variant="light" />
                  <span className="truncate text-xs text-ink-500">Follow us</span>
                </div>
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
