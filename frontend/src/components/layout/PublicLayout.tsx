import { Suspense, lazy, useEffect, useRef } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Header } from './Header';
import { Footer } from './Footer';
import { MobileTabBar } from './MobileTabBar';
import { PwaPrompts } from '@/components/pwa/PwaPrompts';
import { LocalBusinessJsonLd } from '@/components/Seo';
import { Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import { cn } from '@/lib/utils';

// Lazy-load heavy interactive overlays (zod, react-hook-form, motion) only when opened.
const CartDrawer = lazy(() => import('@/components/cart/CartDrawer').then((m) => ({ default: m.CartDrawer })));
const AuthModal = lazy(() => import('@/components/auth/AuthModal').then((m) => ({ default: m.AuthModal })));

const BANNER_STYLES = {
  amber: 'border-amber-200 bg-amber-50 text-amber-900',
  red: 'border-red-200 bg-red-50 text-red-900',
  green: 'border-brand-green/30 bg-leaf-50 text-brand-green-dark',
} as const;

function MaintenanceBanner() {
  const { data } = usePublicPlatformStatus();
  const { pathname } = useLocation();
  if (!data?.maintenance_banner.enabled || !data.maintenance_banner.message) {
    return null;
  }
  const tone = data.maintenance_banner.tone ?? 'amber';
  const isHome = pathname === '/';
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'border-b px-3 py-1.5 text-center text-xs font-semibold sm:px-4 sm:py-2 sm:text-sm',
        isHome ? 'relative z-30 mt-14 lg:mt-20' : 'mt-14 lg:mt-20',
        BANNER_STYLES[tone],
      )}
    >
      <div className="container-page flex items-center justify-center gap-2">
        <AlertTriangle className="size-4 shrink-0" aria-hidden />
        <span>{data.maintenance_banner.message}</span>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function DeferredOverlays() {
  const { authModalOpen } = useAuth();
  const { isOpen, lastAddedName, cartError } = useCart();
  const [searchParams] = useSearchParams();
  const shouldMountAuth = authModalOpen || searchParams.has('auth');
  const shouldMountCart = isOpen || Boolean(lastAddedName) || Boolean(cartError);

  return (
    <>
      {shouldMountCart && (
        <Suspense fallback={null}>
          <CartDrawer />
        </Suspense>
      )}
      {shouldMountAuth && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}
    </>
  );
}

function PageFallback() {
  return (
    <div className="container-page space-y-4 pt-20 pb-14 sm:space-y-6 sm:pt-32 sm:pb-20" aria-busy="true" aria-label="Loading page">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-5 w-2/3" />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/3]" />)}
      </div>
    </div>
  );
}

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand-green-dark focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <ScrollToTop />
      <LocalBusinessJsonLd />
      <Header />
      <MaintenanceBanner />
      <main id="main" className="flex-1">
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <MobileTabBar />
      <DeferredOverlays />
      <PwaPrompts />
    </div>
  );
}
