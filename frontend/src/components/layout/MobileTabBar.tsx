import { NavLink } from 'react-router-dom';
import { Coffee, Home, Receipt, ShoppingBag, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { cn } from '@/lib/utils';

/** Thumb-friendly bottom navigation for phones (hidden on large screens). */
export function MobileTabBar() {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { cart, openDrawer } = useCart();

  const itemClass = (isActive: boolean) =>
    cn(
      'flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
      isActive ? 'text-brand-green-dark' : 'text-ink-500',
    );

  return (
    <nav aria-label="Quick navigation" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-white/95 backdrop-blur-xl lg:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        <li>
          <NavLink to="/" end className={({ isActive }) => itemClass(isActive)}>
            {({ isActive }) => (
              <>
                <span className={cn('flex h-6 w-10 items-center justify-center rounded-full transition-colors', isActive && 'bg-leaf-50')}>
                  <Home className="size-4.5" strokeWidth={isActive ? 2.4 : 1.8} aria-hidden />
                </span>
                Home
              </>
            )}
          </NavLink>
        </li>
        <li>
          <NavLink to="/menu" className={({ isActive }) => itemClass(isActive)}>
            {({ isActive }) => (
              <>
                <span className={cn('flex h-6 w-10 items-center justify-center rounded-full transition-colors', isActive && 'bg-leaf-50')}>
                  <Coffee className="size-4.5" strokeWidth={isActive ? 2.4 : 1.8} aria-hidden />
                </span>
                Menu
              </>
            )}
          </NavLink>
        </li>
        <li>
          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open cart (${cart.total_items} items)`}
            className="flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-ink-500 transition-colors hover:text-brand-green-dark"
          >
            <span className="relative flex h-6 w-10 items-center justify-center rounded-full">
              <ShoppingBag className="size-4.5" strokeWidth={1.8} aria-hidden />
              {cart.total_items > 0 && (
                <span className="absolute -top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-green px-1 text-[10px] font-bold text-white">
                  {cart.total_items > 99 ? '99+' : cart.total_items}
                </span>
              )}
            </span>
            Cart
          </button>
        </li>
        <li>
          <NavLink to="/orders" className={({ isActive }) => itemClass(isActive)}>
            {({ isActive }) => (
              <>
                <span className={cn('flex h-6 w-10 items-center justify-center rounded-full transition-colors', isActive && 'bg-leaf-50')}>
                  <Receipt className="size-4.5" strokeWidth={isActive ? 2.4 : 1.8} aria-hidden />
                </span>
                Orders
              </>
            )}
          </NavLink>
        </li>
        <li>
          {isAuthenticated ? (
            <NavLink to="/account" className={({ isActive }) => itemClass(isActive)}>
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-6 w-10 items-center justify-center rounded-full transition-colors', isActive && 'bg-leaf-50')}>
                    <User className="size-4.5" strokeWidth={isActive ? 2.4 : 1.8} aria-hidden />
                  </span>
                  Account
                </>
              )}
            </NavLink>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-ink-500 transition-colors hover:text-brand-green-dark"
            >
              <span className="flex h-6 w-10 items-center justify-center rounded-full">
                <User className="size-4.5" strokeWidth={1.8} aria-hidden />
              </span>
              Sign In
            </button>
          )}
        </li>
      </ul>
    </nav>
  );
}
