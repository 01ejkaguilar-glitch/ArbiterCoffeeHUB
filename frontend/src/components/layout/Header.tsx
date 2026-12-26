import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Briefcase, Menu, Phone, ShoppingBag, User, X } from 'lucide-react';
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
              {isAuthenticated && (
                <ButtonLink
                  to="/account/notifications"
                  variant="outline"
                  size="lg"
                  className="mt-3 w-full justify-between"
                  onClick={() => setOpen(false)}
                >
                  <span className="inline-flex items-center gap-2">
                    <Bell className="size-4" aria-hidden /> Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span className="inline-flex min-w-6 h-6 items-center justify-center rounded-full bg-brand-green px-1.5 text-xs font-bold text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </ButtonLink>
              )}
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
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] bottom-0 z-40 overflow-y-auto bg-white pb-24 lg:hidden"
          >
            <nav aria-label="Mobile" className="container-page flex flex-col gap-1 py-6">
              <OpenStatusBadge className="mb-4 self-start" />
              {NAV_LINKS.map((l, i) => (
                <motion.div key={l.to} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}>
                  <NavLink
                    to={l.to}
                    end={l.end}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      cn('block rounded-2xl px-4 py-3.5 font-display text-2xl font-bold', isActive ? 'bg-leaf-50 text-brand-green-dark' : 'text-brand-black hover:bg-ink-50')
                    }
                  >
                    {l.label}
                  </NavLink>
                </motion.div>
              ))}
              <div className="mt-6 grid grid-cols-2 gap-3">
                {isAuthenticated ? (
                  <ButtonLink to="/account" size="lg" onClick={() => setOpen(false)}>
                    My Account
                  </ButtonLink>
                ) : (
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => {
                      setOpen(false);
                      openAuthModal('login');
                    }}
                  >
                    Sign In
                  </Button>
                )}
                <a href={toTelHref(contact.phone)} className="inline-flex h-13 items-center justify-center gap-2 rounded-full border border-ink-200 font-semibold">
                  <Phone className="size-4" /> Call
                </a>
              </div>
              {isAuthenticated && (
                <ButtonLink
                  to="/account/notifications"
                  variant="outline"
                  size="lg"
                  className="mt-3 w-full justify-between"
                  onClick={() => setOpen(false)}
                >
                  <span className="inline-flex items-center gap-2">
                    <Bell className="size-4" aria-hidden /> Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span className="inline-flex min-w-6 h-6 items-center justify-center rounded-full bg-brand-green px-1.5 text-xs font-bold text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </ButtonLink>
              )}
              {hasAnyRole(user, MANAGER_ROLES) && (
                <ButtonLink
                  to={defaultManagePath(user)}
                  variant="outline"
                  size="lg"
                  className="mt-3 w-full"
                  onClick={() => setOpen(false)}
                >
                  Open Management Console
                </ButtonLink>
              )}
              {hasAnyRole(user, STAFF_ROLES) && (
                <ButtonLink to={defaultStaffPath(user)} variant="secondary" size="lg" className="mt-3 w-full" onClick={() => setOpen(false)}>
                  <Briefcase className="size-4" aria-hidden /> Open Staff Operations
                </ButtonLink>
              )}
              <SocialLinks social={contact.social_media} variant="light" className="mt-8" />
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
