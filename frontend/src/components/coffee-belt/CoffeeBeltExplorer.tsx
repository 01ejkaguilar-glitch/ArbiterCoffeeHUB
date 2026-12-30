import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Globe2,
  Layers,
  MapPin,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, SmartImage } from '@/components/ui/primitives';
import { assetUrl } from '@/lib/api';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import {
  ARBITER_SHOP_COORDS,
  mapBeansToGlobe,
  resolveRegionFocus,
  type GeoCoord,
  type MappedBeanOrigin,
} from '@/lib/coffeeBeltGeo';
import { cn } from '@/lib/utils';
import type { CoffeeBean } from '@/types/api';

const CoffeeBeltMapCanvas = lazy(() => import('./CoffeeBeltMapCanvas'));
const CoffeeBeltGlobeCanvas = lazy(() => import('./CoffeeBeltGlobeCanvas'));

export interface CoffeeBeltExplorerProps {
  mode: 'full' | 'teaser';
  beans: CoffeeBean[];
  visibleBeanIds?: Set<number>;
  todayBeanIds?: Set<number>;
  activeRegionFilter?: string;
  onOpenBeanDetails?: (bean: CoffeeBean) => void;
  className?: string;
}

function splitNotes(notes?: string | null): string[] {
  return (notes ?? '')
    .split(/[,;•]/)
    .map((n) => n.trim())
    .filter(Boolean);
}

function GlobeFallback({
  origins,
  selectedId,
  onSelect,
}: {
  origins: MappedBeanOrigin[];
  selectedId: number | null;
  onSelect: (item: MappedBeanOrigin) => void;
}) {
  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-emerald-400/20 bg-linear-to-br from-[#061811] via-[#0a2319] to-[#040f0a] p-4 text-white">
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
          <Globe2 className="size-3.5" aria-hidden />
          Coffee Belt · 23.5°N – 23.5°S
        </div>
        <p className="mt-2 text-xs text-white/75">
          Interactive 3D view is unavailable on this device. Tap an origin below to inspect its distance and elevation.
        </p>
      </div>

      <div className="my-3 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto pr-1">
        {origins.filter((o) => o.isVisible).map((item) => (
          <button
            key={item.bean.id}
            type="button"
            onClick={() => onSelect(item)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              selectedId === item.bean.id
                ? 'border-emerald-300 bg-emerald-400 text-brand-black'
                : item.isServingToday
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/15',
            )}
          >
            {item.isServingToday && <span className="size-1.5 rounded-full bg-amber-400" />}
            {item.bean.name}
          </button>
        ))}
      </div>

      <p className="text-[11px] text-white/55">
        Destination: <strong className="text-emerald-300">{ARBITER_SHOP_COORDS.sublabel}</strong>
      </p>
    </div>
  );
}

function GlobeShimmer({ is3d = false }: { is3d?: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-emerald-200/80">
      <div className="relative flex size-24 items-center justify-center rounded-full border border-emerald-400/25 bg-[radial-gradient(circle_at_35%_35%,rgba(52,211,153,0.32),rgba(4,15,10,0.9))]">
        <Globe2 className="size-9 animate-pulse text-emerald-300" aria-hidden />
      </div>
      <span className="text-xs font-medium tracking-wide text-white/65">
        {is3d ? 'Loading 3D Coffee Belt…' : 'Loading Coffee Belt Map…'}
      </span>
    </div>
  );
}

export function CoffeeBeltExplorer({
  mode,
  beans,
  visibleBeanIds,
  todayBeanIds,
  activeRegionFilter = 'all',
  onOpenBeanDetails,
  className,
}: CoffeeBeltExplorerProps) {
  const { data: platformStatus } = usePublicPlatformStatus();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [shouldLoadMap, setShouldLoadMap] = useState(mode === 'full');
  const [webglFailed, setWebglFailed] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [tilt25d, setTilt25d] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [selectedBeanId, setSelectedBeanId] = useState<number | null>(null);
  const [focusTarget, setFocusTarget] = useState<GeoCoord | null>(null);
  const [focusSeq, setFocusSeq] = useState(0);

  // System Admin controls whether Option 1 (Three.js 3D WebGL globe) is active.
  // Defaults to false so Option 3 (2.5D animated SVG map) is served with zero WebGL/Three.js download.
  const use3dGlobe = Boolean(platformStatus?.switches?.coffee_belt_3d_globe_enabled) && !webglFailed;
  const globeFallbackActive = Boolean(platformStatus?.switches?.coffee_belt_3d_globe_enabled) && webglFailed;

  // Lazy-mount map/globe only when scrolled near the viewport (keeps HomePage LCP super fast)
  useEffect(() => {
    if (shouldLoadMap) return;
    const node = wrapperRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoadMap(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoadMap(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldLoadMap]);

  const mappedOrigins = useMemo(
    () => mapBeansToGlobe(beans, { visibleIds: visibleBeanIds, todayIds: todayBeanIds }),
    [beans, visibleBeanIds, todayBeanIds],
  );

  const todayOrigins = useMemo(
    () => mappedOrigins.filter((o) => o.isServingToday),
    [mappedOrigins],
  );

  const selectedOrigin = useMemo(
    () => mappedOrigins.find((o) => o.bean.id === selectedBeanId) ?? null,
    [mappedOrigins, selectedBeanId],
  );

  const quickChips = useMemo(() => {
    if (todayOrigins.length > 0) {
      const rest = mappedOrigins.filter((o) => !o.isServingToday && o.isVisible).slice(0, Math.max(0, 5 - todayOrigins.length));
      return [...todayOrigins, ...rest];
    }
    return mappedOrigins.filter((o) => o.isVisible).slice(0, 5);
  }, [todayOrigins, mappedOrigins]);

  // Smoothly focus globe when region filter tab changes in /beans
  useEffect(() => {
    if (mode !== 'full') return;
    const target = resolveRegionFocus(activeRegionFilter, mappedOrigins);
    setFocusTarget(target);
    setFocusSeq((n) => n + 1);
    // Clear selection if selected bean is hidden by the new filter
    if (selectedBeanId !== null && visibleBeanIds && !visibleBeanIds.has(selectedBeanId)) {
      setSelectedBeanId(null);
    }
  }, [activeRegionFilter, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectOrigin = (origin: MappedBeanOrigin) => {
    setSelectedBeanId(origin.bean.id);
    setFocusTarget({ lat: origin.lat, lng: origin.lng });
    setFocusSeq((n) => n + 1);
    setAutoRotate(false);
  };

  const handleResetView = () => {
    setSelectedBeanId(null);
    setZoom(mode === 'teaser' ? 1.04 : 1.0);
    setFocusTarget({ lat: 10.5, lng: 106.0 });
    setFocusSeq((n) => n + 1);
    setAutoRotate(true);
  };

  const handleUnavailable = () => setWebglFailed(true);

  if (mode === 'teaser') {
    const activePreview = selectedOrigin ?? todayOrigins[0] ?? mappedOrigins[0] ?? null;
    const previewNotes = splitNotes(activePreview?.bean.tasting_notes).slice(0, 3);

    return (
      <div
        ref={wrapperRef}
        className={cn(
          'relative overflow-hidden rounded-3xl border border-emerald-400/20 bg-brand-black text-white shadow-lift',
          className,
        )}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.28),transparent_58%),radial-gradient(ellipse_at_bottom_left,rgba(0,104,55,0.24),transparent_60%)]"
        />

        <div className="relative grid items-center gap-5 p-4 sm:gap-6 sm:p-7 lg:grid-cols-12 lg:gap-8 lg:p-9">
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/12 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300 sm:text-[11px]">
              <Globe2 className="size-3.5" aria-hidden />
              The Coffee Belt · 23.5°N – 23.5°S
            </span>

            <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-white sm:text-4xl">
              Trace every cup from <span className="italic text-emerald-400">origin</span> to Mindoro.
            </h2>

            <p className="mt-2.5 text-xs leading-relaxed text-white/75 sm:text-sm">
              Spin our interactive 3D globe to explore where Arbiter&apos;s beans grow across the tropical Coffee Belt — pin heights scale with elevation, with live routes curving into Bongabong.
            </p>

            {quickChips.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {quickChips.map((item) => {
                  const isActive = activePreview?.bean.id === item.bean.id;
                  return (
                    <button
                      key={item.bean.id}
                      type="button"
                      onClick={() => handleSelectOrigin(item)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        isActive
                          ? 'border-emerald-300 bg-emerald-400 text-brand-black'
                          : item.isServingToday
                            ? 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                            : 'border-white/15 bg-white/8 text-white/85 hover:bg-white/15',
                      )}
                    >
                      {item.isServingToday && (
                        <span className={cn('size-1.5 rounded-full', isActive ? 'bg-brand-black' : 'bg-amber-400')} />
                      )}
                      {item.bean.name}
                    </button>
                  );
                })}
              </div>
            )}

            {activePreview && (
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-display text-sm font-bold text-white sm:text-base">
                        {activePreview.bean.name}
                      </p>
                      {activePreview.isServingToday && (
                        <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          Serving Today
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/70">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3 text-emerald-400" aria-hidden />
                        {activePreview.matchedLocation}
                      </span>
                      {activePreview.bean.elevation && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Mountain className="size-3 text-emerald-400" aria-hidden />
                          {activePreview.bean.elevation}
                        </span>
                      )}
                      <span className="tabular-nums text-emerald-300">
                        ~{activePreview.distanceToShopKm.toLocaleString()} km
                      </span>
                    </p>
                  </div>
                </div>
                {previewNotes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {previewNotes.map((note) => (
                      <span
                        key={note}
                        className="rounded-full bg-emerald-400/12 px-2 py-0.5 text-[10px] font-medium text-emerald-200"
                      >
                        {note}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <ButtonLink to="/beans" size="md">
                Explore Full Coffee Belt <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
              <span className="text-[11px] text-white/55">
                {beans.length} origins mapped
              </span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-72.5 w-full overflow-hidden rounded-2xl border border-white/10 bg-[#05120c]/70 sm:h-90 lg:h-100">
              {globeFallbackActive ? (
                <GlobeFallback
                  origins={mappedOrigins}
                  selectedId={selectedBeanId}
                  onSelect={handleSelectOrigin}
                />
              ) : shouldLoadMap ? (
                <Suspense fallback={<GlobeShimmer is3d={use3dGlobe} />}>
                  {use3dGlobe ? (
                    <CoffeeBeltGlobeCanvas
                      origins={mappedOrigins}
                      selectedBeanId={selectedBeanId}
                      focusTarget={focusTarget}
                      focusSeq={focusSeq}
                      autoRotate={autoRotate}
                      zoom={zoom}
                      onSelectBean={handleSelectOrigin}
                      onUserInteract={() => setAutoRotate(false)}
                      onUnavailable={handleUnavailable}
                    />
                  ) : (
                    <CoffeeBeltMapCanvas
                      origins={mappedOrigins}
                      selectedBeanId={selectedBeanId}
                      focusTarget={focusTarget}
                      focusSeq={focusSeq}
                      tilt25d={tilt25d}
                      zoom={zoom}
                      onSelectBean={handleSelectOrigin}
                    />
                  )}
                </Suspense>
              ) : (
                <GlobeShimmer is3d={use3dGlobe} />
              )}

              {!globeFallbackActive && (
                <>
                  <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-white/10 bg-brand-black/75 px-2.5 py-1 text-[10px] font-medium text-white/75 backdrop-blur-md">
                    <Compass className="size-3 text-emerald-400" aria-hidden />
                    {use3dGlobe ? 'Drag to spin · Tap pins' : 'Tap any pin · Live routes'}
                  </div>

                  <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-full border border-white/10 bg-brand-black/75 p-1 backdrop-blur-md">
                    {use3dGlobe ? (
                      <button
                        type="button"
                        onClick={() => setAutoRotate((v) => !v)}
                        aria-label={autoRotate ? 'Pause rotation' : 'Resume rotation'}
                        className="flex size-7 items-center justify-center rounded-full text-white/80 hover:bg-white/15 hover:text-white"
                      >
                        {autoRotate ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTilt25d((v) => !v)}
                        aria-label={tilt25d ? 'Switch to flat map view' : 'Switch to 2.5D tilted view'}
                        title={tilt25d ? 'Flat view' : '2.5D view'}
                        className={cn(
                          'flex h-7 items-center gap-1 rounded-full px-2 text-[10px] font-semibold transition-colors',
                          tilt25d ? 'bg-emerald-500/25 text-emerald-200' : 'text-white/80 hover:bg-white/15',
                        )}
                      >
                        <Layers className="size-3" />
                        {tilt25d ? '2.5D' : 'Flat'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetView}
                      aria-label="Reset map view"
                      className="flex size-7 items-center justify-center rounded-full text-white/80 hover:bg-white/15 hover:text-white"
                    >
                      <RotateCcw className="size-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // FULL interactive explorer mode (/beans)
  const selectedNotes = splitNotes(selectedOrigin?.bean.tasting_notes);
  const selectedImage = assetUrl(selectedOrigin?.bean.image_url);

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'overflow-hidden rounded-3xl border border-emerald-500/20 bg-brand-black text-white shadow-lift',
        className,
      )}
    >
      {/* Header / Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300 sm:text-[11px]">
            <Globe2 className="size-3.5" aria-hidden />
            {use3dGlobe ? '3D Coffee Belt' : '2.5D Coffee Belt'} · 23.5°N – 23.5°S
          </span>

          <div className="hidden items-center gap-3 text-[11px] text-white/65 md:flex">
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-amber-400" /> Serving Today
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-emerald-400" /> Catalog Origin
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-white" /> Arbiter Mindoro
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {!globeFallbackActive && (
            <>
              {use3dGlobe ? (
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  aria-label={autoRotate ? 'Pause auto-rotate' : 'Resume auto-rotate'}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 text-[11px] font-semibold text-white/85 hover:bg-white/15"
                >
                  {autoRotate ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                  <span className="hidden sm:inline">{autoRotate ? 'Pause' : 'Spin'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setTilt25d((v) => !v)}
                  aria-label={tilt25d ? 'Switch to flat map view' : 'Switch to 2.5D tilted view'}
                  className={cn(
                    'inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors',
                    tilt25d
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/15',
                  )}
                >
                  <Layers className="size-3.5" />
                  <span className="hidden sm:inline">{tilt25d ? '2.5D' : 'Flat'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(use3dGlobe ? 0.75 : 1.0, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
                className="flex size-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 hover:bg-white/15"
              >
                <ZoomOut className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(use3dGlobe ? 1.55 : 2.5, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
                className="flex size-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 hover:bg-white/15"
              >
                <ZoomIn className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                aria-label="Reset map view to Bongabong, Mindoro"
                className="flex size-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 hover:bg-white/15"
              >
                <RotateCcw className="size-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 text-[11px] font-semibold text-white/85 hover:bg-white/15 lg:hidden"
          >
            {mobileExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            {mobileExpanded ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      {/* Interactive Map / Globe Stage + Inspector Panel */}
      <div className={cn('grid lg:grid-cols-12', !mobileExpanded && 'hidden lg:grid')}>
        <div className="relative h-85 w-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.16),rgba(5,16,11,0.95)_70%)] sm:h-105 lg:col-span-7 lg:h-120">
          {globeFallbackActive ? (
            <div className="h-full p-4">
              <GlobeFallback
                origins={mappedOrigins}
                selectedId={selectedBeanId}
                onSelect={handleSelectOrigin}
              />
            </div>
          ) : shouldLoadMap ? (
            <Suspense fallback={<GlobeShimmer is3d={use3dGlobe} />}>
              {use3dGlobe ? (
                <CoffeeBeltGlobeCanvas
                  origins={mappedOrigins}
                  selectedBeanId={selectedBeanId}
                  focusTarget={focusTarget}
                  focusSeq={focusSeq}
                  autoRotate={autoRotate}
                  zoom={zoom}
                  onSelectBean={handleSelectOrigin}
                  onUserInteract={() => setAutoRotate(false)}
                  onUnavailable={handleUnavailable}
                />
              ) : (
                <CoffeeBeltMapCanvas
                  origins={mappedOrigins}
                  selectedBeanId={selectedBeanId}
                  focusTarget={focusTarget}
                  focusSeq={focusSeq}
                  tilt25d={tilt25d}
                  zoom={zoom}
                  onSelectBean={handleSelectOrigin}
                />
              )}
            </Suspense>
          ) : (
            <GlobeShimmer is3d={use3dGlobe} />
          )}

          {!globeFallbackActive && (
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-white/10 bg-brand-black/75 px-3 py-1 text-[10px] font-medium text-white/75 backdrop-blur-md sm:text-[11px]">
              <Compass className="size-3.5 text-emerald-400" aria-hidden />
              {use3dGlobe ? 'Drag to orbit · Taller pins = higher elevation' : 'Tap any pin · Taller pins = higher elevation'}
            </div>
          )}
        </div>

        {/* Right Origin Inspector */}
        <aside className="flex flex-col justify-between gap-4 border-t border-white/10 bg-white/3 p-4 sm:p-6 lg:col-span-5 lg:border-t-0 lg:border-l">
          {selectedOrigin ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {selectedImage ? (
                    <SmartImage
                      src={selectedImage}
                      alt={selectedOrigin.bean.name}
                      label={selectedOrigin.bean.name}
                      className="size-16 shrink-0 rounded-2xl border border-white/10 object-cover"
                    />
                  ) : (
                    <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
                      <MapPin className="size-6" aria-hidden />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedOrigin.isServingToday && (
                        <Badge tone="green" className="bg-amber-400/20 text-amber-300 ring-amber-400/30">
                          <Sparkles className="size-3" aria-hidden /> Serving Today
                        </Badge>
                      )}
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                        {selectedOrigin.bean.origin_country}
                      </span>
                    </div>
                    <h3 className="mt-0.5 truncate font-display text-xl font-bold text-white">
                      {selectedOrigin.bean.name}
                    </h3>
                    <p className="truncate text-xs text-white/65">{selectedOrigin.matchedLocation}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Elevation</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-white tabular-nums">
                    <Mountain className="size-4 text-emerald-400" aria-hidden />
                    {selectedOrigin.bean.elevation || '—'}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">To Bongabong</p>
                  <p className="mt-1 text-sm font-bold text-emerald-300 tabular-nums">
                    ~{selectedOrigin.distanceToShopKm.toLocaleString()} km
                  </p>
                </div>
                {selectedOrigin.bean.processing_method && (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Process</p>
                    <p className="mt-1 truncate text-xs font-semibold text-white">
                      {selectedOrigin.bean.processing_method}
                    </p>
                  </div>
                )}
                {selectedOrigin.bean.variety && (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Variety</p>
                    <p className="mt-1 truncate text-xs font-semibold text-white">
                      {selectedOrigin.bean.variety}
                    </p>
                  </div>
                )}
              </div>

              {selectedNotes.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/50">
                    Tasting Notes
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNotes.map((note) => (
                      <span
                        key={note}
                        className="rounded-full border border-emerald-400/25 bg-emerald-400/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200"
                      >
                        {note}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {onOpenBeanDetails && (
                  <Button type="button" size="sm" onClick={() => onOpenBeanDetails(selectedOrigin.bean)}>
                    View Full Details <ArrowRight className="size-3.5" aria-hidden />
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-white/20 text-white hover:bg-white/10"
                  onClick={() => setSelectedBeanId(null)}
                >
                  All Origins
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white sm:text-xl">
                  Why the Coffee Belt?
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-white/70 sm:text-sm">
                  Between the Tropic of Cancer (<strong>23.5°N</strong>) and Tropic of Capricorn (<strong>23.5°S</strong>), rich volcanic soil, steady rainfall, and highland altitudes create the sweet, complex flavors in every cup we serve in Bongabong.
                </p>
              </div>

              {todayOrigins.length > 0 && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    <span className="size-1.5 animate-pulse rounded-full bg-amber-400" />
                    Serving Today on Bar
                  </p>
                  <div className="space-y-1.5">
                    {todayOrigins.map((item) => (
                      <button
                        key={item.bean.id}
                        type="button"
                        onClick={() => handleSelectOrigin(item)}
                        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-left transition-colors hover:bg-amber-500/20"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">{item.bean.name}</p>
                          <p className="truncate text-[11px] text-amber-200/85">
                            {item.matchedLocation}
                            {item.bean.elevation ? ` · ${item.bean.elevation}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] font-semibold text-amber-300">Fly →</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-white/50">
                  Quick Jump
                </p>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {mappedOrigins.filter((o) => o.isVisible).map((item) => (
                    <button
                      key={item.bean.id}
                      type="button"
                      onClick={() => handleSelectOrigin(item)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        item.isServingToday
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                          : 'border-white/15 bg-white/5 text-white/85 hover:border-emerald-400/50 hover:bg-emerald-500/15',
                      )}
                    >
                      {item.bean.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Legend (mobile) & Destination */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-white/60">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-white" />
              Arbiter · Bongabong, Mindoro
            </span>
            <span className="tabular-nums text-emerald-300">
              {mappedOrigins.filter((o) => o.isVisible).length} / {mappedOrigins.length} shown
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
