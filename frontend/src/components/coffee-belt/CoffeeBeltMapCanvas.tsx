import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, GeoJsonProperties, Geometry, Position } from 'geojson';
import landAtlas from 'world-atlas/land-110m.json';
import {
  ARBITER_SHOP_COORDS,
  COFFEE_BELT_LAT,
  type GeoCoord,
  type MappedBeanOrigin,
} from '@/lib/coffeeBeltGeo';
import { cn } from '@/lib/utils';

export interface CoffeeBeltMapCanvasProps {
  origins: MappedBeanOrigin[];
  selectedBeanId: number | null;
  focusTarget: GeoCoord | null;
  focusSeq: number;
  tilt25d: boolean;
  zoom: number;
  onSelectBean: (origin: MappedBeanOrigin) => void;
}

interface TooltipState {
  xPct: number;
  yPct: number;
  name: string;
  location: string;
  elevation: string | null;
  distanceKm?: number;
  isToday: boolean;
  isShop?: boolean;
}

const SVG_W = 1000;
const SVG_H = 500;

// Focus vertically slightly around the Coffee Belt (-52°S to +62°N feels rich & spacious)
const LAT_MAX = 68;
const LAT_MIN = -56;

function project(lat: number, lng: number): [number, number] {
  const x = ((lng + 180) / 360) * SVG_W;
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * SVG_H;
  return [x, y];
}

function buildRingPath(rings: Position[][]): string {
  const parts: string[] = [];
  for (const ring of rings) {
    if (ring.length < 3) continue;
    let prevLng = ring[0][0];
    const [sx, sy] = project(ring[0][1], ring[0][0]);
    parts.push(`M${sx.toFixed(1)},${sy.toFixed(1)}`);
    for (let i = 1; i < ring.length; i++) {
      const [lng, lat] = ring[i];
      const [px, py] = project(lat, lng);
      if (Math.abs(lng - prevLng) > 180) {
        parts.push(`M${px.toFixed(1)},${py.toFixed(1)}`);
      } else {
        parts.push(`L${px.toFixed(1)},${py.toFixed(1)}`);
      }
      prevLng = lng;
    }
    parts.push('Z');
  }
  return parts.join('');
}

function buildWorldLandPath(): string {
  const topology = landAtlas as unknown as Topology<{ land: GeometryCollection }>;
  const land = feature(topology, topology.objects.land) as FeatureCollection<Geometry, GeoJsonProperties>;
  const segments: string[] = [];
  for (const feat of land.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon') {
      segments.push(buildRingPath(geom.coordinates));
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        segments.push(buildRingPath(poly));
      }
    }
  }
  return segments.join(' ');
}

function buildArcPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - Math.min(115, Math.max(26, dist * 0.28));
  return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

function elevationToStemPx(meters: number | null): number {
  if (meters === null) return 14;
  const clamped = Math.max(500, Math.min(2400, meters));
  return 10 + ((clamped - 500) / (2400 - 500)) * 16;
}

export default function CoffeeBeltMapCanvas({
  origins,
  selectedBeanId,
  focusTarget,
  focusSeq,
  tilt25d,
  zoom,
  onSelectBean,
}: CoffeeBeltMapCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [parallax, setParallax] = useState({ rx: 0, ry: 0 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const landPath = useMemo(() => buildWorldLandPath(), []);
  const [, beltTopY] = useMemo(() => project(COFFEE_BELT_LAT, 0), []);
  const [, beltBottomY] = useMemo(() => project(-COFFEE_BELT_LAT, 0), []);
  const [, equatorY] = useMemo(() => project(0, 0), []);
  const [shopX, shopY] = useMemo(() => project(ARBITER_SHOP_COORDS.lat, ARBITER_SHOP_COORDS.lng), []);

  // Re-center map smoothly when focusTarget or zoom changes
  useEffect(() => {
    if (!focusTarget || zoom <= 1.05) {
      setPan({ x: 0, y: 0 });
      return;
    }
    const [fx, fy] = project(focusTarget.lat, focusTarget.lng);
    const maxPanX = ((zoom - 1) * SVG_W) / 2;
    const maxPanY = ((zoom - 1) * SVG_H) / 2;
    const targetX = (SVG_W / 2 - fx) * (zoom - 1) * 0.72;
    const targetY = (SVG_H / 2 - fy) * (zoom - 1) * 0.72;
    setPan({
      x: Math.max(-maxPanX, Math.min(maxPanX, targetX)),
      y: Math.max(-maxPanY, Math.min(maxPanY, targetY)),
    });
  }, [focusTarget, focusSeq, zoom]);

  const activeArcs = useMemo(() => {
    const selected = origins.find((o) => o.bean.id === selectedBeanId);
    const today = origins.filter((o) => o.isServingToday && o.bean.id !== selectedBeanId);
    const list: MappedBeanOrigin[] = [];
    if (selected) list.push(selected);
    list.push(...today);
    if (list.length === 0) {
      list.push(...origins.filter((o) => o.isVisible).slice(0, 2));
    }
    return list.slice(0, 4).map((origin, idx) => {
      const [ox, oy] = project(origin.lat, origin.lng);
      const isSelected = selectedBeanId !== null && origin.bean.id === selectedBeanId;
      return {
        origin,
        isSelected,
        d: buildArcPath(ox, oy, shopX, shopY),
        duration: isSelected ? 2.6 : 3.4 + idx * 0.35,
      };
    });
  }, [origins, selectedBeanId, shopX, shopY]);

  // Compute SVG viewBox for smooth zoom + pan
  const viewBox = useMemo(() => {
    const z = Math.max(1, Math.min(2.6, zoom));
    const vbW = SVG_W / z;
    const vbH = SVG_H / z;
    const cx = SVG_W / 2 - pan.x / z;
    const cy = SVG_H / 2 - pan.y / z;
    const vx = Math.max(0, Math.min(SVG_W - vbW, cx - vbW / 2));
    const vy = Math.max(0, Math.min(SVG_H - vbH, cy - vbH / 2));
    return `${vx.toFixed(1)} ${vy.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`;
  }, [zoom, pan]);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;

    if (dragRef.current.active && zoom > 1.05) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const maxPanX = ((zoom - 1) * SVG_W) / 2;
      const maxPanY = ((zoom - 1) * SVG_H) / 2;
      setPan({
        x: Math.max(-maxPanX, Math.min(maxPanX, dragRef.current.origX + dx * 1.15)),
        y: Math.max(-maxPanY, Math.min(maxPanY, dragRef.current.origY + dy * 1.15)),
      });
      return;
    }

    if (!tilt25d || prefersReducedMotion || e.pointerType !== 'mouse') return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setParallax({ rx: -ny * 3.2, ry: nx * 4.2 });
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1.05) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleStagePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleStagePointerLeave = () => {
    dragRef.current.active = false;
    setParallax({ rx: 0, ry: 0 });
    setTooltip(null);
  };

  const showPinTooltip = (origin: MappedBeanOrigin, x: number, y: number) => {
    setTooltip({
      xPct: (x / SVG_W) * 100,
      yPct: (y / SVG_H) * 100,
      name: origin.bean.name,
      location: origin.matchedLocation,
      elevation: origin.bean.elevation ?? null,
      distanceKm: origin.distanceToShopKm,
      isToday: origin.isServingToday,
    });
  };

  const tiltTransform =
    tilt25d && !prefersReducedMotion
      ? `perspective(1100px) rotateX(${(16 + parallax.rx).toFixed(2)}deg) rotateY(${parallax.ry.toFixed(2)}deg) scale(1.03)`
      : 'none';

  return (
    <div
      ref={stageRef}
      onPointerMove={handleStagePointerMove}
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerLeave={handleStagePointerLeave}
      className={cn(
        'relative flex h-full w-full items-center justify-center overflow-hidden bg-linear-to-b from-[#f3f9f5] via-[#ebf5ef] to-[#f6faf7] select-none',
        zoom > 1.05 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default',
      )}
      style={{ touchAction: 'pan-y' }}
    >
      {/* Subtle tilted ground shadow under the 2.5D plane */}
      {tilt25d && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-10 bottom-6 h-16 rounded-full bg-brand-green-dark/12 blur-3xl"
        />
      )}

      <div
        className="relative h-full w-full transition-transform duration-300 ease-out"
        style={{
          transform: tiltTransform,
          transformStyle: 'preserve-3d',
        }}
      >
        <svg
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="h-full w-full"
          role="img"
          aria-label="Interactive Coffee Belt map showing coffee bean origins between 23.5 degrees North and 23.5 degrees South"
        >
          <defs>
            <linearGradient id="cb-ocean-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f4faf6" />
              <stop offset="50%" stopColor="#e8f3ec" />
              <stop offset="100%" stopColor="#f4faf6" />
            </linearGradient>
            <linearGradient id="cb-belt-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(0,146,69,0.04)" />
              <stop offset="50%" stopColor="rgba(0,146,69,0.11)" />
              <stop offset="100%" stopColor="rgba(0,146,69,0.04)" />
            </linearGradient>
            <linearGradient id="cb-land-belt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0b7a44" />
              <stop offset="50%" stopColor="#006837" />
              <stop offset="100%" stopColor="#0b7a44" />
            </linearGradient>
            <clipPath id="cb-belt-clip">
              <rect x={0} y={beltTopY} width={SVG_W} height={beltBottomY - beltTopY} />
            </clipPath>
            <filter id="cb-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#006837" floodOpacity="0.35" />
            </filter>
            <filter id="cb-arc-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodColor="#004d28" floodOpacity="0.5" />
            </filter>
          </defs>

          {/* Light botanical ocean backdrop */}
          <rect x={0} y={0} width={SVG_W} height={SVG_H} fill="url(#cb-ocean-grad)" />

          {/* Coffee Belt corridor wash */}
          <rect
            x={0}
            y={beltTopY}
            width={SVG_W}
            height={beltBottomY - beltTopY}
            fill="url(#cb-belt-grad)"
          />

          {/* Subtle graticule grid */}
          <g stroke="rgba(0,104,55,0.08)" strokeWidth="0.7">
            {Array.from({ length: 13 }).map((_, idx) => {
              const lng = -180 + idx * 30;
              const [x] = project(0, lng);
              return <line key={`lng-${lng}`} x1={x} y1={0} x2={x} y2={SVG_H} />;
            })}
            {[-45, -30, -15, 15, 30, 45, 60].map((lat) => {
              const [, y] = project(lat, 0);
              return <line key={`lat-${lat}`} x1={0} y1={y} x2={SVG_W} y2={y} />;
            })}
          </g>

          {/* Base continents outside the Coffee Belt */}
          <path d={landPath} fill="#d5e5db" stroke="#b4cfbf" strokeWidth="0.75" />

          {/* Highlighted specialty-coffee continents inside 23.5°N – 23.5°S */}
          <path
            d={landPath}
            clipPath="url(#cb-belt-clip)"
            fill="url(#cb-land-belt)"
            stroke="#004d28"
            strokeWidth="0.85"
          />

          {/* Tropic of Cancer, Equator, Tropic of Capricorn lines + labels */}
          <g>
            <line
              x1={0}
              y1={beltTopY}
              x2={SVG_W}
              y2={beltTopY}
              stroke="rgba(0,104,55,0.45)"
              strokeWidth="1.1"
              strokeDasharray="6 5"
            />
            <line
              x1={0}
              y1={beltBottomY}
              x2={SVG_W}
              y2={beltBottomY}
              stroke="rgba(0,104,55,0.45)"
              strokeWidth="1.1"
              strokeDasharray="6 5"
            />
            <line
              x1={0}
              y1={equatorY}
              x2={SVG_W}
              y2={equatorY}
              stroke="rgba(180,83,9,0.35)"
              strokeWidth="0.9"
              strokeDasharray="3 6"
            />
            <text x={14} y={beltTopY - 5} fill="#006837" fontSize="9" fontWeight="700" letterSpacing="1.2">
              23.5°N · TROPIC OF CANCER
            </text>
            <text x={14} y={equatorY - 4} fill="#b45309" fontSize="8" fontWeight="700" letterSpacing="1.2">
              0° · EQUATOR
            </text>
            <text x={14} y={beltBottomY + 12} fill="#006837" fontSize="9" fontWeight="700" letterSpacing="1.2">
              23.5°S · TROPIC OF CAPRICORN
            </text>
          </g>

          {/* Animated Trade Arcs — White & Yellow (Origin -> Bongabong, Oriental Mindoro) */}
          <g fill="none" filter="url(#cb-arc-shadow)">
            {activeArcs.map(({ origin, d, isSelected, duration }) => {
              const strokeColor = origin.isServingToday ? '#facc15' : '#ffffff';
              const beadFill = origin.isServingToday ? '#fef08a' : '#facc15';
              return (
                <g key={`arc-${origin.bean.id}`}>
                  <path
                    d={d}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 2.4 : 1.7}
                    strokeOpacity={isSelected ? 0.55 : 0.42}
                  />
                  <motion.path
                    d={d}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 2.4 : 1.8}
                    strokeLinecap="round"
                    strokeDasharray="6 10"
                    initial={{ strokeDashoffset: 0 }}
                    animate={prefersReducedMotion ? undefined : { strokeDashoffset: -32 }}
                    transition={
                      prefersReducedMotion
                        ? undefined
                        : { duration: isSelected ? 1.8 : 2.6, repeat: Infinity, ease: 'linear' }
                    }
                  />
                  {!prefersReducedMotion && (
                    <circle r={isSelected ? 3.9 : 3.1} fill={beadFill} stroke="#004d28" strokeWidth="1.0" filter="url(#cb-glow)">
                      <animateMotion dur={`${duration}s`} repeatCount="indefinite" path={d} />
                    </circle>
                  )}
                </g>
              );
            })}
          </g>

          {/* Arbiter Coffee Shop Home Beacon (Bongabong, Oriental Mindoro) */}
          <g
            transform={`translate(${shopX}, ${shopY})`}
            className="cursor-pointer"
            onPointerEnter={() =>
              setTooltip({
                xPct: (shopX / SVG_W) * 100,
                yPct: (shopY / SVG_H) * 100,
                name: ARBITER_SHOP_COORDS.label,
                location: ARBITER_SHOP_COORDS.sublabel,
                elevation: null,
                isToday: false,
                isShop: true,
              })
            }
            onPointerLeave={() => setTooltip(null)}
          >
            {!prefersReducedMotion && (
              <motion.circle
                r={7}
                fill="none"
                stroke="#009245"
                strokeWidth="1.8"
                initial={{ scale: 0.7, opacity: 0.9 }}
                animate={{ scale: 2.3, opacity: 0 }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
              />
            )}
            <line x1={0} y1={0} x2={0} y2={-18} stroke="#1a1a1a" strokeWidth="1.8" strokeOpacity="0.9" />
            <circle cx={0} cy={0} r={3.6} fill="#009245" stroke="#ffffff" strokeWidth="1.1" />
            <circle cx={0} cy={-18} r={4.8} fill="#1a1a1a" stroke="#ffffff" strokeWidth="1.5" filter="url(#cb-glow)" />
            <text
              x={8}
              y={-15}
              fill="#1a1a1a"
              stroke="#ffffff"
              strokeWidth="3"
              paintOrder="stroke"
              fontSize="9.5"
              fontWeight="700"
            >
              Arbiter · Mindoro
            </text>
          </g>

          {/* Elevation-Scaled 2.5D Origin Pins */}
          <g>
            {origins.map((item) => {
              const [ox, oy] = project(item.lat, item.lng);
              const isSelected = selectedBeanId !== null && item.bean.id === selectedBeanId;
              const isToday = item.isServingToday;
              const stem = elevationToStemPx(item.elevationMeters) * (isSelected ? 1.2 : 1);
              const color = isSelected
                ? '#1a1a1a'
                : isToday
                  ? '#d97706'
                  : item.isVisible
                    ? '#009245'
                    : '#94a3b8';
              const ringColor = isSelected ? '#009245' : '#f59e0b';
              const opacity = isSelected || isToday || item.isVisible ? 1 : 0.42;

              return (
                <g
                  key={item.bean.id}
                  transform={`translate(${ox}, ${oy})`}
                  opacity={opacity}
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.bean.name} — ${item.matchedLocation}${item.bean.elevation ? `, ${item.bean.elevation}` : ''}`}
                  className="cursor-pointer outline-none focus-visible:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBean(item);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectBean(item);
                    }
                  }}
                  onPointerEnter={() => showPinTooltip(item, ox, oy)}
                  onPointerLeave={() => setTooltip(null)}
                  onFocus={() => showPinTooltip(item, ox, oy)}
                  onBlur={() => setTooltip(null)}
                >
                  {(isToday || isSelected) && !prefersReducedMotion && (
                    <motion.circle
                      r={5.5}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="1.6"
                      initial={{ scale: 0.7, opacity: 0.9 }}
                      animate={{ scale: isSelected ? 2.6 : 2.1, opacity: 0 }}
                      transition={{
                        duration: isSelected ? 1.8 : 2.4,
                        repeat: Infinity,
                        ease: 'easeOut',
                      }}
                    />
                  )}

                  {/* Ground contact dot */}
                  <circle cx={0} cy={0} r={2.2} fill={color} fillOpacity="0.65" />

                  {/* Vertical stem scaled by elevation */}
                  <line x1={0} y1={0} x2={0} y2={-stem} stroke={color} strokeWidth={isSelected ? 2.1 : 1.4} strokeOpacity="0.88" />

                  {/* Pin head */}
                  <circle
                    cx={0}
                    cy={-stem}
                    r={isSelected ? 5.4 : isToday ? 4.6 : item.isVisible ? 3.6 : 2.6}
                    fill={color}
                    stroke="#ffffff"
                    strokeWidth="1.2"
                    filter={isSelected || isToday ? 'url(#cb-glow)' : undefined}
                  />

                  {/* Larger transparent hit target for comfortable mobile tapping */}
                  <circle cx={0} cy={-stem / 2} r={14} fill="transparent" />
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Floating 2D Tooltip */}
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border border-ink-200 bg-white/95 px-2.5 py-1.5 text-left shadow-lift backdrop-blur-md"
          style={{
            left: `${Math.max(16, Math.min(84, tooltip.xPct))}%`,
            top: `${Math.max(16, tooltip.yPct - 4)}%`,
          }}
        >
          <div className="flex items-center gap-1.5">
            <span
              className={
                tooltip.isShop
                  ? 'size-1.5 rounded-full bg-brand-black'
                  : tooltip.isToday
                    ? 'size-1.5 rounded-full bg-amber-500'
                    : 'size-1.5 rounded-full bg-brand-green'
              }
            />
            <p className="whitespace-nowrap text-xs font-bold text-brand-black">{tooltip.name}</p>
          </div>
          <p className="whitespace-nowrap text-[10px] text-ink-600">
            {tooltip.location}
            {tooltip.elevation ? ` · ${tooltip.elevation}` : ''}
            {tooltip.distanceKm !== undefined ? ` · ~${tooltip.distanceKm.toLocaleString()} km` : ''}
          </p>
        </div>
      )}
    </div>
  );
}
