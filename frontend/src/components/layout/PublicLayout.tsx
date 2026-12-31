import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Megaphone } from 'lucide-react';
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
  amber: 'border-amber-200/90 bg-amber-50 text-amber-950',
  red: 'border-red-200/90 bg-red-50 text-red-950',
  green: 'border-brand-green/25 bg-leaf-50 text-brand-green-dark',
} as const;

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
  const { data } = usePublicPlatformStatus();
  const banner = data?.maintenance_banner;
  const showBanner = Boolean(banner?.enabled && banner.message?.trim());
  const tone = banner?.tone ?? 'amber';
  const BannerIcon = tone === 'green' ? Megaphone : AlertTriangle;

  const bannerRef = useRef<HTMLDivElement>(null);
  const [bannerHeight, setBannerHeight] = useState(0);

  useLayoutEffect(() => {
    if (!showBanner) {
      setBannerHeight(0);
      return;
    }
    const el = bannerRef.current;
    if (!el) return;

    const update = () => {
      setBannerHeight(Math.ceil(el.getBoundingClientRect().height));
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [showBanner, banner?.message, tone]);

  const topBanner = showBanner ? (
    <div
      ref={bannerRef}
      role="status"
      aria-live="polite"
      className={cn(
        'pt-safe border-b text-center text-xs font-semibold sm:text-sm',
        BANNER_STYLES[tone],
      )}
    >
      <div className="container-page flex items-center justify-center gap-1.5 py-1.5 sm:gap-2 sm:py-2">
        <BannerIcon className="size-3.5 shrink-0 sm:size-4" aria-hidden />
        <span className="leading-snug">{banner?.message}</span>
      </div>
    </div>
  ) : undefined;

  const layoutStyle = {
    '--maintenance-banner-height': showBanner ? `${bannerHeight}px` : '0px',
    '--header-top-offset': showBanner ? `${bannerHeight}px` : 'env(safe-area-inset-top)',
  } as CSSProperties;

  return (
    <div className="flex min-h-dvh flex-col" style={layoutStyle}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-full focus:bg-brand-green-dark focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <ScrollToTop />
      <LocalBusinessJsonLd />
      <Header topBanner={topBanner} />
      <main
        id="main"
        className="flex-1"
        style={showBanner && bannerHeight > 0 ? { marginTop: `${bannerHeight}px` } : undefined}
      >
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
