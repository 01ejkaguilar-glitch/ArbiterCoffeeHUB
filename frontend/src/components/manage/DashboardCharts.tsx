import { useMemo, useState } from 'react';
import { cn, formatPrice } from '@/lib/utils';
import type { SalesAnalytics } from '@/types/api';

export interface DailySeriesPoint {
  date: string;
  label: string;
  shortLabel: string;
  revenue: number;
  orders: number;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getShopTodayDate(): Date {
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function buildContinuousSeries(
  days: number,
  daily: SalesAnalytics['daily_sales'],
): DailySeriesPoint[] {
  const byDate = new Map<string, { revenue: number; orders: number }>();
  for (const row of daily) {
    const key = String(row.date).slice(0, 10);
    const prev = byDate.get(key) ?? { revenue: 0, orders: 0 };
    byDate.set(key, {
      revenue: prev.revenue + Number(row.sales ?? row.total ?? row.revenue ?? 0),
      orders: prev.orders + Number(row.orders ?? 0),
    });
  }

  const labelFmt = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', weekday: 'short' });
  const shortFmt = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric' });
  const today = getShopTodayDate();

  const points: DailySeriesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toIsoDate(d);
    const entry = byDate.get(key) ?? { revenue: 0, orders: 0 };
    points.push({
      date: key,
      label: labelFmt.format(d),
      shortLabel: shortFmt.format(d),
      revenue: entry.revenue,
      orders: entry.orders,
    });
  }
  return points;
}

export function MiniSparkline({ points, className }: { points: number[]; className?: string }) {
  const w = 120;
  const h = 34;
  const pad = 3;
  const max = Math.max(1, ...points);
  const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;

  const coords = points.map((v, i) => ({
    x: pad + i * step,
    y: h - pad - (v / max) * (h - pad * 2),
  }));
  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = coords.length
    ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`
    : '';

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn('overflow-visible', className)} aria-hidden>
      {areaPath && <path d={areaPath} fill="rgba(255,255,255,0.18)" />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="rgba(255,255,255,0.9)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {coords.length > 0 && (
        <circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          r="3"
          fill="#ffffff"
        />
      )}
    </svg>
  );
}

export function RevenueTrendChart({
  days,
  daily,
  metric,
  mode,
}: {
  days: number;
  daily: SalesAnalytics['daily_sales'];
  metric: 'revenue' | 'orders';
  mode: 'area' | 'bar';
}) {
  const points = useMemo(() => buildContinuousSeries(days, daily), [days, daily]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const defaultIdx = useMemo(() => {
    for (let i = points.length - 1; i >= 0; i--) {
      if ((metric === 'revenue' ? points[i].revenue : points[i].orders) > 0) return i;
    }
    return points.length - 1;
  }, [points, metric]);

  const activeIdx = hoveredIdx !== null && hoveredIdx < points.length ? hoveredIdx : defaultIdx;
  const active = points[activeIdx];

  const values = points.map((p) => (metric === 'revenue' ? p.revenue : p.orders));
  const maxVal = Math.max(1, ...values);
  const totalMetric = values.reduce((sum, v) => sum + v, 0);

  const svgW = 680;
  const svgH = 180;
  const padL = 8;
  const padR = 8;
  const padT = 12;
  const padB = 6;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const slotW = points.length > 0 ? chartW / points.length : chartW;
  const pointX = (i: number) => padL + slotW * i + slotW / 2;
  const pointY = (val: number) => padT + chartH - (val / maxVal) * chartH;

  const coords = points.map((p, i) => ({
    x: pointX(i),
    y: pointY(metric === 'revenue' ? p.revenue : p.orders),
  }));

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = coords.length
    ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + chartH).toFixed(1)} Z`
    : '';

  const tickIndices = useMemo(() => {
    const count = points.length;
    if (count <= 7) return points.map((_, i) => i);
    const maxTicks = count >= 60 ? 6 : 7;
    const step = Math.max(1, Math.floor((count - 1) / (maxTicks - 1)));
    const result: number[] = [];
    for (let i = 0; i < count; i += step) result.push(i);
    if (result[result.length - 1] !== count - 1) result.push(count - 1);
    return result;
  }, [points]);

  const mobileTickIndices = useMemo(() => {
    const count = points.length;
    if (count <= 4) return points.map((_, i) => i);
    const step = (count - 1) / 3;
    return [0, Math.round(step), Math.round(step * 2), count - 1];
  }, [points]);

  const handlePointerSelect = (e: React.PointerEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    if (e.type === 'pointermove' && e.buttons === 0 && e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.max(0, Math.min(points.length - 1, Math.floor(relX * points.length)));
    setHoveredIdx(idx);
  };

  const activeAvg = active && active.orders > 0 ? active.revenue / active.orders : 0;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Live readout strip */}
      <div className="flex flex-col gap-1.5 rounded-2xl bg-ink-50 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:text-sm">
        <div className="flex items-center gap-2">
          <span className="size-2 shrink-0 rounded-full bg-brand-green" aria-hidden />
          <span className="font-semibold text-brand-black">{active?.label ?? '—'}</span>
          {hoveredIdx === null && totalMetric > 0 && (
            <span className="hidden text-[11px] text-ink-500 sm:inline">(latest activity — hover or tap chart)</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
          <span>
            <span className="text-ink-500">Revenue: </span>
            <strong className="text-brand-green-dark">{formatPrice(active?.revenue ?? 0)}</strong>
          </span>
          <span>
            <span className="text-ink-500">Orders: </span>
            <strong className="text-brand-black">{active?.orders ?? 0}</strong>
          </span>
          {activeAvg > 0 && (
            <span className="hidden sm:inline">
              <span className="text-ink-500">Avg: </span>
              <strong className="text-brand-black">{formatPrice(activeAvg)}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Responsive SVG Canvas */}
      <div className="relative" onMouseLeave={() => setHoveredIdx(null)}>
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="aspect-[16/8] w-full touch-pan-y select-none sm:aspect-[16/5.5]"
          role="img"
          aria-label={`${metric === 'revenue' ? 'Revenue' : 'Orders'} over the last ${days} days`}
          onPointerDown={handlePointerSelect}
          onPointerMove={handlePointerSelect}
        >
          <defs>
            <linearGradient id="arbiter-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#009245" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#006837" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + chartH - t * chartH;
            return (
              <line
                key={t}
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke="#e5e7eb"
                strokeWidth="1"
                strokeDasharray={t === 0 ? undefined : '4 4'}
              />
            );
          })}

          {/* Area or Bars */}
          {mode === 'area' ? (
            <>
              <path d={areaPath} fill="url(#arbiter-area-fill)" />
              <path
                d={linePath}
                fill="none"
                stroke="#006837"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {active && coords[activeIdx] && (
                <>
                  <line
                    x1={coords[activeIdx].x}
                    y1={padT}
                    x2={coords[activeIdx].x}
                    y2={padT + chartH}
                    stroke="#009245"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                    opacity="0.7"
                  />
                  <circle
                    cx={coords[activeIdx].x}
                    cy={coords[activeIdx].y}
                    r="6"
                    fill="#009245"
                    opacity="0.2"
                  />
                  <circle
                    cx={coords[activeIdx].x}
                    cy={coords[activeIdx].y}
                    r="3.5"
                    fill="#006837"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </>
              )}
            </>
          ) : (
            points.map((p, i) => {
              const val = metric === 'revenue' ? p.revenue : p.orders;
              const barW = Math.max(3, Math.min(28, slotW * 0.62));
              const x = pointX(i) - barW / 2;
              const rawH = val > 0 ? Math.max(4, (val / maxVal) * chartH) : 2;
              const y = padT + chartH - rawH;
              const isActive = i === activeIdx;
              return (
                <rect
                  key={p.date}
                  x={x}
                  y={y}
                  width={barW}
                  height={rawH}
                  rx={Math.min(5, barW / 2)}
                  fill={val === 0 ? '#e5e7eb' : isActive ? '#009245' : '#006837'}
                  opacity={val === 0 ? 0.6 : isActive ? 1 : 0.82}
                  className="transition-all duration-150"
                />
              );
            })
          )}

          {/* Invisible interactive hit columns */}
          {points.map((p, i) => (
            <rect
              key={`hit-${p.date}`}
              x={padL + slotW * i}
              y={padT}
              width={slotW}
              height={chartH}
              fill="transparent"
              className="cursor-pointer outline-none"
              tabIndex={0}
              aria-label={`${p.label}: ${formatPrice(p.revenue)}, ${p.orders} orders`}
              onMouseEnter={() => setHoveredIdx(i)}
              onFocus={() => setHoveredIdx(i)}
              onClick={() => setHoveredIdx(i)}
            />
          ))}
        </svg>

        {/* Crisp HTML X-axis date ticks (legible on mobile) */}
        <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] font-medium text-ink-500 sm:hidden">
          {mobileTickIndices.map((idx) => (
            <span
              key={`m-tick-${points[idx].date}`}
              className={cn(idx === activeIdx && 'font-bold text-brand-green-dark')}
            >
              {points[idx].shortLabel}
            </span>
          ))}
        </div>
        <div className="mt-1.5 hidden items-center justify-between px-1 text-[11px] font-medium text-ink-500 sm:flex">
          {tickIndices.map((idx) => (
            <span
              key={`d-tick-${points[idx].date}`}
              className={cn(idx === activeIdx && 'font-bold text-brand-green-dark')}
            >
              {points[idx].shortLabel}
            </span>
          ))}
        </div>

        {totalMetric === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-5">
            <span className="max-w-[90%] rounded-full border border-ink-200 bg-white/95 px-3.5 py-1.5 text-center text-[11px] font-medium text-ink-500 shadow-soft sm:text-xs">
              No paid orders recorded in the last {days} days yet
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export interface DonutDatum {
  key: string;
  label: string;
  count: number;
  total: number;
  color: string;
}

export function InteractiveDonutChart({
  items,
  emptyText,
  unitLabel = 'orders',
}: {
  items: DonutDatum[];
  emptyText: string;
  unitLabel?: string;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const totalCount = items.reduce((s, i) => s + i.count, 0);
  const totalAmount = items.reduce((s, i) => s + i.total, 0);
  const useAmount = totalAmount > 0;
  const denom = useAmount ? totalAmount : totalCount;

  const active = useMemo(() => {
    if (items.length === 0) return null;
    if (selectedKey) {
      const match = items.find((i) => i.key === selectedKey);
      if (match) return match;
    }
    return [...items].sort((a, b) => (useAmount ? b.total - a.total : b.count - a.count))[0];
  }, [items, selectedKey, useAmount]);

  if (items.length === 0 || denom === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 px-4 text-center text-xs text-ink-500 sm:text-sm">
        {emptyText}
      </div>
    );
  }

  const radius = 56;
  const strokeW = 18;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const segments = items.map((item) => {
    const val = useAmount ? item.total : item.count;
    const frac = denom > 0 ? val / denom : 0;
    const len = frac * circumference;
    const seg = {
      ...item,
      pct: Math.round(frac * 100),
      dashArray: `${Math.max(0, len - 2)} ${circumference}`,
      dashOffset: -offset,
    };
    offset += len;
    return seg;
  });

  const activeVal = active ? (useAmount ? active.total : active.count) : 0;
  const activePct = active && denom > 0 ? Math.round((activeVal / denom) * 100) : 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center lg:flex-col">
      <div className="relative size-40 shrink-0 sm:size-44" onMouseLeave={() => setSelectedKey(null)}>
        <svg viewBox="0 0 150 150" className="size-full -rotate-90" role="img" aria-label="Breakdown chart">
          <circle
            cx="75"
            cy="75"
            r={radius}
            fill="none"
            stroke="#f3f4f6"
            strokeWidth={strokeW}
          />
          {segments.map((seg) => {
            const isActive = active?.key === seg.key;
            return (
              <circle
                key={seg.key}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={isActive ? strokeW + 4 : strokeW}
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setSelectedKey(seg.key)}
                onClick={() => setSelectedKey(seg.key)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
          <span className="line-clamp-1 text-[10px] font-semibold uppercase tracking-wider text-ink-500 sm:text-[11px]">
            {active?.label}
          </span>
          <span className="mt-0.5 font-display text-2xl font-bold tabular-nums text-brand-black">
            {activePct}%
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-brand-green-dark">
            {useAmount ? formatPrice(active?.total ?? 0) : `${active?.count ?? 0} ${unitLabel}`}
          </span>
        </div>
      </div>

      <div className="w-full min-w-0 flex-1 space-y-1.5">
        {segments.map((seg) => {
          const isActive = active?.key === seg.key;
          return (
            <button
              key={seg.key}
              type="button"
              onMouseEnter={() => setSelectedKey(seg.key)}
              onClick={() => setSelectedKey(seg.key)}
              className={cn(
                'flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors sm:text-sm',
                isActive ? 'bg-leaf-50 ring-1 ring-brand-green/25' : 'bg-ink-50 hover:bg-ink-100/80',
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} aria-hidden />
                <span className="truncate font-semibold capitalize text-brand-black">{seg.label}</span>
                <span className="shrink-0 text-[11px] text-ink-500">{seg.count}</span>
              </span>
              <span className="shrink-0 font-bold tabular-nums text-brand-green-dark">
                {seg.total > 0 ? formatPrice(seg.total) : `${seg.pct}%`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
