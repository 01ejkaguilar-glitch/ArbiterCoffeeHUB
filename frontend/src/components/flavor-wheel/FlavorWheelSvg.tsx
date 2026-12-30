import { useMemo } from 'react';
import {
  ALL_FLAVOR_FAMILIES,
  SPECIALTY_FAMILIES,
  getFlavorFamily,
  getFlavorSubfamily,
  type FlavorFamilyId,
  type FlavorSelection,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';

interface FlavorWheelSvgProps {
  showAllFamilies?: boolean;
  theme?: 'light' | 'dark';
  interactive?: boolean;
  mode?: 'filter' | 'multi-family' | 'highlight';
  activeSelection?: FlavorSelection | null;
  onSelect?: (next: FlavorSelection | null) => void;
  selectedFamilies?: FlavorFamilyId[];
  onToggleFamily?: (id: FlavorFamilyId) => void;
  highlightedFamilies?: Set<FlavorFamilyId>;
  highlightedSubfamilies?: Set<string>;
  beanCounts?: { byFamily: Record<string, number>; bySubfamily: Record<string, number> };
  sizeClassName?: string;
  hubSubtitle?: string;
  className?: string;
}

const CX = 210;
const CY = 210;
const INNER_R = 68;
const MID_R = 132;
const SUB_INNER_R = 136;
const OUTER_R = 200;
const HUB_R = 61;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcWedge(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number,
): string {
  const gap = Math.min(0.9, (endDeg - startDeg) * 0.04);
  const s = startDeg + gap / 2;
  const e = endDeg - gap / 2;
  const outerStart = polarToCartesian(cx, cy, outerR, s);
  const outerEnd = polarToCartesian(cx, cy, outerR, e);
  const innerEnd = polarToCartesian(cx, cy, innerR, e);
  const innerStart = polarToCartesian(cx, cy, innerR, s);
  const largeArc = e - s > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function radialLabelTransform(r: number, midDeg: number) {
  const pos = polarToCartesian(CX, CY, r, midDeg);
  const norm = ((midDeg % 360) + 360) % 360;
  const isLeftHalf = norm > 180;
  const rotate = isLeftHalf ? norm + 90 : norm - 90;
  return `translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)}) rotate(${rotate.toFixed(2)})`;
}

export function FlavorWheelSvg({
  showAllFamilies = false,
  theme = 'light',
  interactive = true,
  mode = 'filter',
  activeSelection = null,
  onSelect,
  selectedFamilies = [],
  onToggleFamily,
  highlightedFamilies,
  highlightedSubfamilies,
  beanCounts,
  sizeClassName = 'max-w-82.5',
  hubSubtitle,
  className,
}: FlavorWheelSvgProps) {
  const families = showAllFamilies ? ALL_FLAVOR_FAMILIES : SPECIALTY_FAMILIES;
  const isDark = theme === 'dark';

  const layout = useMemo(() => {
    const weights = families.map((f) => Math.max(2.1, f.subfamilies.length));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let cursor = 0;

    return families.map((family, i) => {
      const span = (weights[i] / totalWeight) * 360;
      const startDeg = cursor;
      const endDeg = cursor + span;
      cursor = endDeg;

      const subSpan = span / family.subfamilies.length;
      const subs = family.subfamilies.map((sub, j) => {
        const subStart = startDeg + j * subSpan;
        const subEnd = subStart + subSpan;
        return {
          subfamily: sub,
          startDeg: subStart,
          endDeg: subEnd,
          midDeg: (subStart + subEnd) / 2,
          spanDeg: subSpan,
        };
      });

      return {
        family,
        startDeg,
        endDeg,
        midDeg: (startDeg + endDeg) / 2,
        spanDeg: span,
        subs,
      };
    });
  }, [families]);

  const hasFilter = mode === 'filter' && activeSelection !== null;
  const hasMulti = mode === 'multi-family' && selectedFamilies.length > 0;
  const hasHighlight =
    mode === 'highlight' &&
    Boolean((highlightedFamilies && highlightedFamilies.size > 0) || (highlightedSubfamilies && highlightedSubfamilies.size > 0));
  const anyActive = hasFilter || hasMulti || hasHighlight;

  const selectedFamilySet = useMemo(() => new Set(selectedFamilies), [selectedFamilies]);

  const isFamilyActive = (famId: FlavorFamilyId) => {
    if (mode === 'filter') return activeSelection?.familyId === famId;
    if (mode === 'multi-family') return selectedFamilySet.has(famId);
    return highlightedFamilies?.has(famId) ?? false;
  };

  const isSubActive = (famId: FlavorFamilyId, subId: string) => {
    if (mode === 'filter') {
      if (!activeSelection) return false;
      if (activeSelection.subfamilyId) return activeSelection.subfamilyId === subId;
      return activeSelection.familyId === famId;
    }
    if (mode === 'multi-family') return selectedFamilySet.has(famId);
    return highlightedSubfamilies?.has(subId) ?? false;
  };

  const handleFamilyClick = (famId: FlavorFamilyId) => {
    if (!interactive) return;
    if (mode === 'multi-family') {
      onToggleFamily?.(famId);
      return;
    }
    if (mode === 'filter') {
      if (activeSelection?.familyId === famId && !activeSelection.subfamilyId && !activeSelection.descriptor) {
        onSelect?.(null);
      } else {
        onSelect?.({ familyId: famId });
      }
    }
  };

  const handleSubClick = (famId: FlavorFamilyId, subId: string) => {
    if (!interactive) return;
    if (mode === 'multi-family') {
      onToggleFamily?.(famId);
      return;
    }
    if (mode === 'filter') {
      if (activeSelection?.subfamilyId === subId && !activeSelection.descriptor) {
        onSelect?.({ familyId: famId });
      } else {
        onSelect?.({ familyId: famId, subfamilyId: subId });
      }
    }
  };

  const strokeColor = isDark ? '#0e1f16' : '#ffffff';
  const hubFill = isDark ? '#14291e' : '#ffffff';
  const hubStroke = isDark ? 'rgba(255,255,255,0.16)' : '#e2e8e4';

  const hubTitle = useMemo(() => {
    if (mode === 'filter' && activeSelection) {
      if (activeSelection.descriptor) return activeSelection.descriptor;
      if (activeSelection.subfamilyId) {
        return getFlavorSubfamily(activeSelection.subfamilyId)?.subfamily.shortLabel ?? 'Selected';
      }
      return getFlavorFamily(activeSelection.familyId)?.shortLabel ?? 'Selected';
    }
    if (mode === 'multi-family' && selectedFamilies.length > 0) {
      return `${selectedFamilies.length} Selected`;
    }
    if (mode === 'highlight' && highlightedFamilies && highlightedFamilies.size > 0) {
      return `${highlightedFamilies.size} ${highlightedFamilies.size === 1 ? 'Family' : 'Families'}`;
    }
    return showAllFamilies ? 'Full Wheel' : 'Flavor Wheel';
  }, [mode, activeSelection, selectedFamilies.length, highlightedFamilies, showAllFamilies]);

  const hubMeta = useMemo(() => {
    if (hubSubtitle) return hubSubtitle;
    if (mode === 'filter' && activeSelection) {
      const count = activeSelection.subfamilyId
        ? beanCounts?.bySubfamily[activeSelection.subfamilyId]
        : beanCounts?.byFamily[activeSelection.familyId];
      if (typeof count === 'number') return `${count} ${count === 1 ? 'bean' : 'beans'} · Tap to reset`;
      return 'Tap to reset';
    }
    if (mode === 'multi-family') return interactive ? 'Tap families' : 'Taste profile';
    if (mode === 'highlight') return 'Cup profile';
    return interactive ? 'Tap a slice' : 'Sensory map';
  }, [hubSubtitle, mode, activeSelection, beanCounts, interactive]);

  return (
    <div className={cn('mx-auto w-full select-none', sizeClassName, className)}>
      <svg
        viewBox="0 0 420 420"
        className="h-auto w-full overflow-visible"
        role={interactive ? 'group' : 'img'}
        aria-label={
          showAllFamilies
            ? 'Interactive coffee flavor wheel with 9 sensory families'
            : 'Interactive coffee flavor wheel with 6 specialty cup families'
        }
      >
        {/* Inner Ring — Core Families */}
        {layout.map(({ family, startDeg, endDeg, midDeg, spanDeg }) => {
          const active = isFamilyActive(family.id);
          const count = beanCounts?.byFamily[family.id];
          const zeroMatches = typeof count === 'number' && count === 0 && mode === 'filter';
          const opacity = anyActive
            ? active
              ? 1
              : isDark
                ? 0.24
                : 0.28
            : zeroMatches
              ? 0.42
              : 0.94;
          const labelSize = spanDeg < 34 ? 9 : spanDeg < 45 ? 10 : 11;

          return (
            <g
              key={family.id}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={`${family.label} family${typeof count === 'number' ? `, ${count} matching beans` : ''}`}
              aria-pressed={interactive ? active : undefined}
              onClick={() => handleFamilyClick(family.id)}
              onKeyDown={(e) => {
                if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleFamilyClick(family.id);
                }
              }}
              className={cn(
                'transition-opacity duration-200 focus:outline-none',
                interactive && 'cursor-pointer hover:opacity-100',
              )}
              style={{ opacity }}
            >
              <title>
                {family.label}
                {typeof count === 'number' ? ` (${count})` : ''} — {family.description}
              </title>
              <path
                d={describeArcWedge(CX, CY, INNER_R, MID_R, startDeg, endDeg)}
                fill={family.color}
                stroke={active ? (isDark ? '#ffffff' : '#0f1713') : strokeColor}
                strokeWidth={active ? 2.4 : 1.5}
              />
              {spanDeg >= 24 && (
                <text
                  transform={radialLabelTransform((INNER_R + MID_R) / 2, midDeg)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#ffffff"
                  fontSize={labelSize}
                  fontWeight={700}
                  letterSpacing="0.01em"
                  className="pointer-events-none"
                >
                  {family.shortLabel}
                </text>
              )}
            </g>
          );
        })}

        {/* Outer Ring — Sub-families */}
        {layout.map(({ family, subs }) =>
          subs.map(({ subfamily, startDeg, endDeg, midDeg, spanDeg }) => {
            const active = isSubActive(family.id, subfamily.id);
            const exactSubActive =
              mode === 'filter' && activeSelection?.subfamilyId === subfamily.id;
            const count = beanCounts?.bySubfamily[subfamily.id];
            const zeroMatches = typeof count === 'number' && count === 0 && mode === 'filter';
            const opacity = anyActive
              ? active
                ? exactSubActive
                  ? 1
                  : 0.94
                : isDark
                  ? 0.16
                  : 0.2
              : zeroMatches
                ? 0.34
                : 0.88;
            const labelSize = spanDeg < 14 ? 8 : spanDeg < 18 ? 8.8 : 9.5;

            return (
              <g
                key={subfamily.id}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={`${subfamily.label} (${family.label})${typeof count === 'number' ? `, ${count} matching beans` : ''}`}
                aria-pressed={interactive ? active : undefined}
                onClick={() => handleSubClick(family.id, subfamily.id)}
                onKeyDown={(e) => {
                  if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleSubClick(family.id, subfamily.id);
                  }
                }}
                className={cn(
                  'transition-opacity duration-200 focus:outline-none',
                  interactive && 'cursor-pointer hover:opacity-100',
                )}
                style={{ opacity }}
              >
                <title>
                  {subfamily.label} ({family.label})
                  {subfamily.isCaution ? ' • QC / Roast note' : ''}
                  {typeof count === 'number' ? ` — ${count} beans` : ''}
                </title>
                <path
                  d={describeArcWedge(CX, CY, SUB_INNER_R, OUTER_R, startDeg, endDeg)}
                  fill={subfamily.color}
                  stroke={exactSubActive ? (isDark ? '#ffffff' : '#0f1713') : strokeColor}
                  strokeWidth={exactSubActive ? 2.4 : 1.4}
                />
                {spanDeg >= 10 && (
                  <text
                    transform={radialLabelTransform((SUB_INNER_R + OUTER_R) / 2, midDeg)}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ffffff"
                    fontSize={labelSize}
                    fontWeight={600}
                    className="pointer-events-none"
                  >
                    {subfamily.shortLabel}
                  </text>
                )}
              </g>
            );
          }),
        )}

        {/* Center Hub */}
        <g
          role={interactive && mode === 'filter' && activeSelection ? 'button' : undefined}
          tabIndex={interactive && mode === 'filter' && activeSelection ? 0 : undefined}
          aria-label="Reset flavor wheel filter"
          onClick={() => {
            if (interactive && mode === 'filter' && activeSelection) onSelect?.(null);
          }}
          onKeyDown={(e) => {
            if (interactive && mode === 'filter' && activeSelection && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onSelect?.(null);
            }
          }}
          className={cn(interactive && mode === 'filter' && activeSelection && 'cursor-pointer')}
        >
          <circle cx={CX} cy={CY} r={HUB_R} fill={hubFill} stroke={hubStroke} strokeWidth={2} />
          <text
            x={CX}
            y={CY - 5}
            textAnchor="middle"
            dominantBaseline="central"
            fill={isDark ? '#ffffff' : '#101b14'}
            fontSize={hubTitle.length > 12 ? 11.5 : 13}
            fontWeight={700}
            className="pointer-events-none"
          >
            {hubTitle}
          </text>
          <text
            x={CX}
            y={CY + 13}
            textAnchor="middle"
            dominantBaseline="central"
            fill={isDark ? 'rgba(255,255,255,0.62)' : '#64748b'}
            fontSize={9.2}
            fontWeight={600}
            className="pointer-events-none"
          >
            {hubMeta}
          </text>
        </g>
      </svg>
    </div>
  );
}
