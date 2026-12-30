import { useMemo } from 'react';
import {
  ALL_FLAVOR_FAMILIES,
  SPECIALTY_FAMILIES,
  getContrastTextColor,
  getFlavorFamily,
  getFlavorSubfamily,
  type FlavorFamilyId,
  type FlavorSelection,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';

interface FlavorWheelSvgProps {
  variant?: 'compact' | 'full';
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
  searchQuery?: string;
  sizeClassName?: string;
  hubSubtitle?: string;
  className?: string;
}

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
  gapScale = 0.04,
): string {
  const span = Math.max(0.01, endDeg - startDeg);
  const gap = Math.min(0.65, span * gapScale);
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

function radialLabelTransform(cx: number, cy: number, r: number, midDeg: number) {
  const pos = polarToCartesian(cx, cy, r, midDeg);
  const norm = ((midDeg % 360) + 360) % 360;
  const isLeftHalf = norm > 180;
  const rotate = isLeftHalf ? norm + 90 : norm - 90;
  return {
    transform: `translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)}) rotate(${rotate.toFixed(2)})`,
    isLeftHalf,
  };
}

export function FlavorWheelSvg({
  variant = 'compact',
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
  searchQuery = '',
  sizeClassName,
  hubSubtitle,
  className,
}: FlavorWheelSvgProps) {
  const isFull = variant === 'full';
  const isDark = theme === 'dark';
  const families = showAllFamilies ? ALL_FLAVOR_FAMILIES : SPECIALTY_FAMILIES;
  const query = searchQuery.trim().toLowerCase();

  // Geometry constants tuned per variant
  const dims = isFull
    ? {
        viewBox: '0 0 900 900',
        cx: 450,
        cy: 450,
        hubR: 70,
        innerR: 75,
        midR: 158,
        subInnerR: 161,
        subOuterR: 248,
        leafInnerR: 251,
        outerR: 304,
        labelR: 313,
      }
    : {
        viewBox: '0 0 420 420',
        cx: 210,
        cy: 210,
        hubR: 54,
        innerR: 59,
        midR: 117,
        subInnerR: 120,
        subOuterR: 171,
        leafInnerR: 174,
        outerR: 202,
        labelR: 210,
      };

  // Equal angular unit per leaf descriptor — mirrors the official radial poster proportions
  const layout = useMemo(() => {
    const totalLeaves = families.reduce(
      (sum, f) => sum + f.subfamilies.reduce((s, sub) => s + sub.descriptors.length, 0),
      0,
    );
    const unitDeg = 360 / Math.max(1, totalLeaves);
    let cursor = 0;

    return families.map((family) => {
      const famStart = cursor;
      const subs = family.subfamilies.map((sub) => {
        const subStart = cursor;
        const leaves = sub.descriptors.map((desc) => {
          const lStart = cursor;
          const lEnd = lStart + unitDeg;
          cursor = lEnd;
          return {
            descriptor: desc,
            startDeg: lStart,
            endDeg: lEnd,
            midDeg: (lStart + lEnd) / 2,
            spanDeg: unitDeg,
          };
        });
        const subEnd = cursor;
        return {
          subfamily: sub,
          startDeg: subStart,
          endDeg: subEnd,
          midDeg: (subStart + subEnd) / 2,
          spanDeg: subEnd - subStart,
          leaves,
        };
      });
      const famEnd = cursor;
      return {
        family,
        startDeg: famStart,
        endDeg: famEnd,
        midDeg: (famStart + famEnd) / 2,
        spanDeg: famEnd - famStart,
        subs,
      };
    });
  }, [families]);

  const hasFilter = mode === 'filter' && activeSelection !== null;
  const hasMulti = mode === 'multi-family' && selectedFamilies.length > 0;
  const hasHighlight =
    mode === 'highlight' &&
    Boolean(
      (highlightedFamilies && highlightedFamilies.size > 0) ||
        (highlightedSubfamilies && highlightedSubfamilies.size > 0),
    );
  const hasSearch = query.length > 0;
  const anyActive = hasFilter || hasMulti || hasHighlight || hasSearch;

  const selectedFamilySet = useMemo(() => new Set(selectedFamilies), [selectedFamilies]);

  const familyMatchesSearch = (family: (typeof families)[number]) => {
    if (!hasSearch) return false;
    return (
      family.label.toLowerCase().includes(query) ||
      family.subfamilies.some(
        (s) =>
          s.label.toLowerCase().includes(query) ||
          s.descriptors.some((d) => d.label.toLowerCase().includes(query)),
      )
    );
  };

  const subMatchesSearch = (sub: (typeof families)[number]['subfamilies'][number]) => {
    if (!hasSearch) return false;
    return (
      sub.label.toLowerCase().includes(query) ||
      sub.descriptors.some((d) => d.label.toLowerCase().includes(query))
    );
  };

  const leafMatchesSearch = (label: string, subLabel: string, famLabel: string) => {
    if (!hasSearch) return false;
    return (
      label.toLowerCase().includes(query) ||
      subLabel.toLowerCase().includes(query) ||
      famLabel.toLowerCase().includes(query)
    );
  };

  const isFamilyActive = (family: (typeof families)[number]) => {
    if (hasSearch) return familyMatchesSearch(family);
    if (mode === 'filter') return activeSelection?.familyId === family.id;
    if (mode === 'multi-family') return selectedFamilySet.has(family.id);
    return highlightedFamilies?.has(family.id) ?? false;
  };

  const isSubActive = (famId: FlavorFamilyId, sub: (typeof families)[number]['subfamilies'][number]) => {
    if (hasSearch) return subMatchesSearch(sub);
    if (mode === 'filter') {
      if (!activeSelection) return false;
      if (activeSelection.subfamilyId) return activeSelection.subfamilyId === sub.id;
      return activeSelection.familyId === famId;
    }
    if (mode === 'multi-family') return selectedFamilySet.has(famId);
    return highlightedSubfamilies?.has(sub.id) ?? false;
  };

  const isLeafActive = (
    famId: FlavorFamilyId,
    famLabel: string,
    subId: string,
    subLabel: string,
    descLabel: string,
  ) => {
    if (hasSearch) return leafMatchesSearch(descLabel, subLabel, famLabel);
    if (mode === 'filter') {
      if (!activeSelection) return false;
      if (activeSelection.descriptor) {
        return activeSelection.descriptor.toLowerCase() === descLabel.toLowerCase();
      }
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

  const handleSubClick = (famId: FlavorFamilyId, subId: string, isTerminal?: boolean, leafLabel?: string) => {
    if (!interactive) return;
    if (mode === 'multi-family') {
      onToggleFamily?.(famId);
      return;
    }
    if (mode === 'filter') {
      if (isTerminal && leafLabel) {
        if (activeSelection?.descriptor?.toLowerCase() === leafLabel.toLowerCase()) {
          onSelect?.({ familyId: famId });
        } else {
          onSelect?.({ familyId: famId, subfamilyId: subId, descriptor: leafLabel });
        }
        return;
      }
      if (activeSelection?.subfamilyId === subId && !activeSelection.descriptor) {
        onSelect?.({ familyId: famId });
      } else {
        onSelect?.({ familyId: famId, subfamilyId: subId });
      }
    }
  };

  const handleLeafClick = (famId: FlavorFamilyId, subId: string, descLabel: string) => {
    if (!interactive) return;
    if (mode === 'multi-family') {
      onToggleFamily?.(famId);
      return;
    }
    if (mode === 'filter') {
      if (activeSelection?.descriptor?.toLowerCase() === descLabel.toLowerCase()) {
        onSelect?.({ familyId: famId, subfamilyId: subId });
      } else {
        onSelect?.({ familyId: famId, subfamilyId: subId, descriptor: descLabel });
      }
    }
  };

  const strokeColor = isDark ? '#0e1f16' : '#ffffff';
  const activeStroke = isDark ? '#ffffff' : '#0f1713';
  const hubFill = isDark ? '#14291e' : '#ffffff';
  const hubStroke = isDark ? 'rgba(255,255,255,0.18)' : '#d9e0dc';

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
      if (typeof count === 'number') return `${count} ${count === 1 ? 'bean' : 'beans'} · Reset`;
      return 'Tap to reset';
    }
    if (mode === 'multi-family') return interactive ? 'Tap families' : 'Taste profile';
    if (mode === 'highlight') return 'Cup profile';
    return interactive ? 'Tap any slice' : 'Sensory map';
  }, [hubSubtitle, mode, activeSelection, beanCounts, interactive]);

  const resolvedSizeClass = sizeClassName ?? (isFull ? 'w-full' : 'max-w-82.5');

  return (
    <div className={cn('mx-auto w-full select-none', resolvedSizeClass, className)}>
      <svg
        viewBox={dims.viewBox}
        className="h-auto w-full overflow-visible"
        role={interactive ? 'group' : 'img'}
        aria-label={
          showAllFamilies
            ? 'Interactive coffee flavor wheel with all 9 families and 85 flavor notes'
            : 'Interactive coffee flavor wheel with 6 specialty cup families'
        }
      >
        {/* Ring 1 — Core Families */}
        {layout.map(({ family, startDeg, endDeg, midDeg, spanDeg }) => {
          const active = isFamilyActive(family);
          const count = beanCounts?.byFamily[family.id];
          const zeroMatches = typeof count === 'number' && count === 0 && mode === 'filter';
          const opacity = anyActive
            ? active
              ? 1
              : isDark
                ? 0.22
                : 0.26
            : zeroMatches
              ? 0.45
              : 0.98;
          const textFill = getContrastTextColor(family.color);
          const labelSize = isFull
            ? spanDeg < 26
              ? 10.5
              : spanDeg < 42
                ? 11.5
                : 13
            : spanDeg < 24
              ? 7.2
              : spanDeg < 34
                ? 8.2
                : 9.2;
          const { transform } = radialLabelTransform(dims.cx, dims.cy, (dims.innerR + dims.midR) / 2, midDeg);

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
                d={describeArcWedge(dims.cx, dims.cy, dims.innerR, dims.midR, startDeg, endDeg, 0.025)}
                fill={family.color}
                stroke={active && !activeSelection?.subfamilyId && !hasSearch ? activeStroke : strokeColor}
                strokeWidth={active && !activeSelection?.subfamilyId && !hasSearch ? (isFull ? 3 : 2.1) : isFull ? 1.8 : 1.1}
              />
              {spanDeg >= (isFull ? 14 : 20) && (
                <text
                  transform={transform}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={textFill}
                  fontSize={labelSize}
                  fontWeight={700}
                  letterSpacing="0.01em"
                  className="pointer-events-none"
                >
                  {isFull ? family.label.toUpperCase() : family.shortLabel}
                </text>
              )}
            </g>
          );
        })}

        {/* Ring 2 — Sub-families (terminal items extend continuously to outerR!) */}
        {layout.map(({ family, subs }) =>
          subs.map(({ subfamily, startDeg, endDeg, midDeg, spanDeg, leaves }) => {
            const active = isSubActive(family.id, subfamily);
            const exactSubActive =
              mode === 'filter' &&
              activeSelection?.subfamilyId === subfamily.id &&
              !activeSelection.descriptor;
            const leafLabel = subfamily.isTerminal ? leaves[0]?.descriptor.label : undefined;
            const exactLeafActive =
              Boolean(leafLabel) &&
              mode === 'filter' &&
              activeSelection?.descriptor?.toLowerCase() === leafLabel?.toLowerCase();
            const count = beanCounts?.bySubfamily[subfamily.id];
            const zeroMatches = typeof count === 'number' && count === 0 && mode === 'filter';
            const opacity = anyActive
              ? active
                ? 1
                : isDark
                  ? 0.16
                  : 0.2
              : zeroMatches
                ? 0.36
                : 0.96;
            const outerRadius = subfamily.isTerminal ? dims.outerR : dims.subOuterR;
            const labelRadius = subfamily.isTerminal
              ? isFull
                ? (dims.subInnerR + dims.subOuterR + 18) / 2
                : (dims.subInnerR + dims.outerR) / 2
              : (dims.subInnerR + dims.subOuterR) / 2;
            const textFill = getContrastTextColor(subfamily.color);
            const labelSize = isFull
              ? spanDeg < 6
                ? 8.5
                : spanDeg < 11
                  ? 9.5
                  : 10.5
              : spanDeg < 11
                ? 6.4
                : spanDeg < 16
                  ? 7.2
                  : 8;
            const { transform } = radialLabelTransform(dims.cx, dims.cy, labelRadius, midDeg);
            const showLabel = isFull ? spanDeg >= 4 : spanDeg >= 9.5;
            const displaySubLabel = isFull ? subfamily.label.toUpperCase() : subfamily.shortLabel;

            return (
              <g
                key={subfamily.id}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={`${subfamily.label} (${family.label})${typeof count === 'number' ? `, ${count} matching beans` : ''}`}
                aria-pressed={interactive ? active : undefined}
                onClick={() => handleSubClick(family.id, subfamily.id, subfamily.isTerminal, leafLabel)}
                onKeyDown={(e) => {
                  if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleSubClick(family.id, subfamily.id, subfamily.isTerminal, leafLabel);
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
                  {subfamily.isCaution ? ' • Roast / QC note' : ''}
                  {typeof count === 'number' ? ` — ${count} beans` : ''}
                </title>
                <path
                  d={describeArcWedge(dims.cx, dims.cy, dims.subInnerR, outerRadius, startDeg, endDeg, 0.03)}
                  fill={subfamily.color}
                  stroke={exactSubActive || exactLeafActive ? activeStroke : strokeColor}
                  strokeWidth={exactSubActive || exactLeafActive ? (isFull ? 3 : 2) : isFull ? 1.4 : 0.9}
                />
                {showLabel && (
                  <text
                    transform={transform}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={textFill}
                    fontSize={labelSize}
                    fontWeight={600}
                    className="pointer-events-none"
                  >
                    {displaySubLabel}
                  </text>
                )}
              </g>
            );
          }),
        )}

        {/* Ring 3 — Exact-Color Individual Flavor Rim (non-terminal leaf descriptors) */}
        {layout.map(({ family, subs }) =>
          subs.map(({ subfamily, leaves }) => {
            if (subfamily.isTerminal) return null;
            return leaves.map(({ descriptor, startDeg, endDeg }) => {
              const active = isLeafActive(
                family.id,
                family.label,
                subfamily.id,
                subfamily.label,
                descriptor.label,
              );
              const exactLeaf =
                mode === 'filter' &&
                activeSelection?.descriptor?.toLowerCase() === descriptor.label.toLowerCase();
              const isVeryLight = getContrastTextColor(descriptor.color) === '#111815';
              const opacity = anyActive
                ? active
                  ? 1
                  : isDark
                    ? 0.14
                    : 0.18
                : 0.98;

              return (
                <g
                  key={`${subfamily.id}-${descriptor.label}`}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={`${descriptor.label} (${subfamily.label}, ${family.label})`}
                  aria-pressed={interactive ? exactLeaf : undefined}
                  onClick={() => handleLeafClick(family.id, subfamily.id, descriptor.label)}
                  onKeyDown={(e) => {
                    if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleLeafClick(family.id, subfamily.id, descriptor.label);
                    }
                  }}
                  className={cn(
                    'transition-opacity duration-200 focus:outline-none',
                    interactive && 'cursor-pointer hover:opacity-100',
                  )}
                  style={{ opacity }}
                >
                  <title>
                    {descriptor.label} — {subfamily.label} ({family.label})
                  </title>
                  <path
                    d={describeArcWedge(dims.cx, dims.cy, dims.leafInnerR, dims.outerR, startDeg, endDeg, 0.04)}
                    fill={descriptor.color}
                    stroke={
                      exactLeaf
                        ? activeStroke
                        : isVeryLight && !isDark
                          ? 'rgba(15,23,19,0.16)'
                          : strokeColor
                    }
                    strokeWidth={exactLeaf ? (isFull ? 2.6 : 1.8) : isFull ? 1.05 : 0.65}
                  />
                </g>
              );
            });
          }),
        )}

        {/* Outer Radial Leaf Labels (full poster variant only) */}
        {isFull &&
          layout.map(({ family, subs }) =>
            subs.map(({ subfamily, leaves }) =>
              leaves.map(({ descriptor, midDeg }) => {
                const active = isLeafActive(
                  family.id,
                  family.label,
                  subfamily.id,
                  subfamily.label,
                  descriptor.label,
                );
                const exactLeaf =
                  mode === 'filter' &&
                  activeSelection?.descriptor?.toLowerCase() === descriptor.label.toLowerCase();
                const opacity = anyActive ? (active ? 1 : 0.25) : 0.92;
                const { transform, isLeftHalf } = radialLabelTransform(dims.cx, dims.cy, dims.labelR, midDeg);
                const dotPos = polarToCartesian(dims.cx, dims.cy, dims.outerR + 4.5, midDeg);
                const labelInk = exactLeaf
                  ? isDark
                    ? '#ffffff'
                    : '#006837'
                  : isDark
                    ? '#e2e8f0'
                    : '#1f2937';

                return (
                  <g
                    key={`lbl-${subfamily.id}-${descriptor.label}`}
                    onClick={() => handleLeafClick(family.id, subfamily.id, descriptor.label)}
                    className={cn('transition-opacity duration-200', interactive && 'cursor-pointer hover:opacity-100')}
                    style={{ opacity }}
                  >
                    <circle
                      cx={dotPos.x}
                      cy={dotPos.y}
                      r={exactLeaf ? 2.6 : 1.7}
                      fill={descriptor.color}
                      stroke={!isDark && getContrastTextColor(descriptor.color) === '#111815' ? 'rgba(15,23,19,0.28)' : 'none'}
                      strokeWidth={0.6}
                    />
                    <text
                      transform={transform}
                      textAnchor={isLeftHalf ? 'end' : 'start'}
                      dominantBaseline="central"
                      fill={labelInk}
                      fontSize={exactLeaf ? 10 : 8.9}
                      fontWeight={exactLeaf || (hasSearch && active) ? 700 : 500}
                      className="select-none"
                    >
                      {descriptor.label.toUpperCase()}
                    </text>
                  </g>
                );
              }),
            ),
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
          <circle cx={dims.cx} cy={dims.cy} r={dims.hubR} fill={hubFill} stroke={hubStroke} strokeWidth={isFull ? 2.2 : 1.8} />
          <text
            x={dims.cx}
            y={dims.cy - (isFull ? 8 : 5)}
            textAnchor="middle"
            dominantBaseline="central"
            fill={isDark ? '#ffffff' : '#101b14'}
            fontSize={
              isFull
                ? hubTitle.length > 13
                  ? 11.5
                  : 14
                : hubTitle.length > 12
                  ? 9.5
                  : 11.2
            }
            fontWeight={700}
            className="pointer-events-none"
          >
            {hubTitle}
          </text>
          <text
            x={dims.cx}
            y={dims.cy + (isFull ? 13 : 11)}
            textAnchor="middle"
            dominantBaseline="central"
            fill={isDark ? 'rgba(255,255,255,0.62)' : '#64748b'}
            fontSize={isFull ? 10.5 : 8.2}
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
