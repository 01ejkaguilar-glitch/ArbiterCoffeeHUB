import { useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, Clock, MapPin, Plus, Star } from 'lucide-react';
import type { CoffeeBean, Product } from '@/types/api';
import { assetUrl } from '@/lib/api';
import { isBestSellerProduct } from '@/data/brandStory';
import { cn, formatPrice } from '@/lib/utils';
import { Badge, SmartImage } from '@/components/ui/primitives';
import { useCart } from '@/context/CartContext';

const isFood = (p: Product) => /food|pastr|snack|meal|sandwich|cake|bread|dessert/i.test(p.category?.name ?? '');

export function ProductCard({ product }: { product: Product }) {
  const available = Boolean(product.is_available);
  const bestSeller =
    product.is_effective_best_seller ??
    product.is_best_seller ??
    isBestSellerProduct(product.name);
  const { addItem } = useCart();
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const handleQuickAdd = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!available || adding) return;
    setAdding(true);
    try {
      const added = await addItem(product, 1);
      if (added) {
        setJustAdded(true);
        window.setTimeout(() => setJustAdded(false), 1200);
      }
    } finally {
      setAdding(false);
    }
  };

  return (
    <Link
      to={`/menu/${product.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-transparent hover:shadow-lift sm:rounded-3xl"
    >
      <div className="relative aspect-4/3 overflow-hidden">
        <SmartImage
          src={assetUrl(product.image_url)}
          alt={product.name}
          kind={isFood(product) ? 'food' : 'coffee'}
          label={product.category?.name}
          className="h-full w-full transition-transform duration-500 group-hover:scale-105"
        />
        {bestSeller && available && (
          <Badge className="absolute top-2.5 left-2.5 bg-amber-400 text-brand-black shadow-xs ring-amber-500/40 sm:top-3 sm:left-3">
            <Star className="size-3 fill-brand-black" aria-hidden /> Best Seller
          </Badge>
        )}
        {!available && (
          <div className="absolute inset-0 flex items-center justify-center bg-brand-black/55">
            <Badge tone="dark">Sold out</Badge>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-5">
        {product.category && <p className="eyebrow mb-1 text-[9px] sm:mb-1.5 sm:text-[10px]">{product.category.name}</p>}
        <h3 className="font-display text-sm font-bold leading-snug text-brand-black sm:text-lg">{product.name}</h3>
        {product.description && <p className="mt-1 line-clamp-2 text-xs text-ink-500 sm:mt-1.5 sm:text-sm">{product.description}</p>}
        <div className="mt-auto flex items-center justify-between pt-2.5 sm:pt-4">
          <span className="text-sm font-bold text-brand-green-dark sm:text-lg">{formatPrice(product.price)}</span>
          {available ? (
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={adding}
              aria-label={`Add ${product.name} to cart`}
              className="flex size-8 items-center justify-center rounded-full bg-leaf-50 text-brand-green-dark transition-colors hover:bg-brand-green-dark hover:text-white disabled:opacity-60 sm:size-10"
            >
              {justAdded ? <Check className="size-3.5 sm:size-4" /> : <Plus className="size-3.5 sm:size-4" />}
            </button>
          ) : (
            <span className="flex size-8 items-center justify-center rounded-full bg-ink-100 text-ink-500 sm:size-10" aria-hidden>
              <ArrowUpRight className="size-3.5 sm:size-4" />
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function BeanCard({
  bean,
  badgeText,
  badgeTone,
  servingWindow,
  promotionText,
  specialNotes,
  horizontal = false,
  compact = false,
  onSelect,
}: {
  bean: CoffeeBean;
  badgeText?: string;
  badgeTone?: 'dark' | 'green';
  servingWindow?: string | null;
  promotionText?: string | null;
  specialNotes?: string | null;
  horizontal?: boolean;
  compact?: boolean;
  onSelect?: (bean: CoffeeBean) => void;
}) {
  const allNotes = (bean.tasting_notes ?? '').split(/[,;•]/).map((n) => n.trim()).filter(Boolean);
  const notes = allNotes.slice(0, 4);
  const resolvedBadge = badgeText ?? (bean.is_featured ? '★ Featured' : null);
  const resolvedBadgeTone = badgeTone ?? 'dark';

  if (compact) {
    const location = [bean.region, bean.origin_country].filter(Boolean).join(', ');
    const quickSpecs =
      [bean.processing_method, bean.producer].filter(Boolean).join(' · ') ||
      [bean.elevation, bean.variety].filter(Boolean).join(' · ');
    const previewNotes = allNotes.slice(0, 2);
    const remainingNotes = allNotes.length - previewNotes.length;
    const compactCardClass =
      'group flex h-full w-full flex-col overflow-hidden rounded-2xl bg-white text-left shadow-soft ring-1 ring-ink-100 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift sm:rounded-3xl';

    const compactBody = (
      <>
        <div className="relative w-full overflow-hidden bg-ink-50/70">
          <SmartImage
            src={assetUrl(bean.image_url)}
            alt={bean.name}
            kind="bean"
            label={bean.origin_country}
            naturalAspect
            className="transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </div>
        <div className="flex flex-1 flex-col p-2.5 sm:p-4">
          {resolvedBadge && (
            <Badge
              tone={resolvedBadgeTone}
              className={cn(
                'mb-1.5 w-fit px-2 py-0.5 text-[10px]',
                resolvedBadgeTone === 'green'
                  ? 'bg-brand-green-dark text-white ring-brand-green-dark'
                  : 'bg-brand-black text-white ring-brand-black',
              )}
            >
              {resolvedBadgeTone === 'green' && (
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" aria-hidden />
              )}
              {resolvedBadge}
            </Badge>
          )}
          <p className="flex items-center gap-1 text-[11px] font-medium text-brand-green-dark sm:text-xs">
            <MapPin className="size-3 shrink-0 sm:size-3.5" aria-hidden />
            <span className="truncate">{location}</span>
          </p>
          <h3 className="mt-0.5 line-clamp-1 font-display text-sm font-bold leading-snug text-brand-black sm:mt-1 sm:text-base">
            {bean.name}
          </h3>
          {quickSpecs && (
            <p className="mt-0.5 truncate text-[11px] text-ink-500 sm:text-xs">{quickSpecs}</p>
          )}
          {previewNotes.length > 0 && (
            <div className="mt-auto flex flex-wrap gap-1 pt-2 sm:gap-1.5 sm:pt-2.5">
              {previewNotes.map((n) => (
                <Badge
                  key={n}
                  tone="green"
                  className="max-w-full truncate px-1.5 py-0.5 text-[10px] sm:px-2 sm:text-[11px]"
                >
                  {n}
                </Badge>
              ))}
              {remainingNotes > 0 && (
                <Badge tone="muted" className="px-1.5 py-0.5 text-[10px] sm:px-2 sm:text-[11px]">
                  +{remainingNotes}
                </Badge>
              )}
            </div>
          )}
        </div>
      </>
    );

    if (onSelect) {
      return (
        <button
          type="button"
          onClick={() => onSelect(bean)}
          className={cn(
            compactCardClass,
            'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-dark',
          )}
        >
          {compactBody}
        </button>
      );
    }

    return <article className={compactCardClass}>{compactBody}</article>;
  }

  return (
    <article
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-ink-100 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift sm:rounded-3xl',
        horizontal && 'md:grid md:grid-cols-12',
      )}
    >
      <div
        className={cn(
          'relative overflow-hidden bg-ink-50/70',
          horizontal && 'md:col-span-5 md:flex md:items-center',
        )}
      >
        <SmartImage
          src={assetUrl(bean.image_url)}
          alt={bean.name}
          kind="bean"
          label={bean.origin_country}
          naturalAspect
          className="transition-transform duration-500 group-hover:scale-[1.02]"
        />
      </div>
      <div className={cn('flex flex-1 flex-col p-3.5 sm:p-5', horizontal && 'md:col-span-7 md:justify-center md:p-8')}>
        {(resolvedBadge || servingWindow) && (
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            {resolvedBadge ? (
              <Badge
                tone={resolvedBadgeTone}
                className={cn(
                  'px-2.5 py-0.5 text-[11px]',
                  resolvedBadgeTone === 'green' ? 'bg-brand-green-dark text-white ring-brand-green-dark' : 'bg-brand-black text-white ring-brand-black',
                )}
              >
                {resolvedBadgeTone === 'green' && (
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" aria-hidden />
                )}
                {resolvedBadge}
              </Badge>
            ) : (
              <span />
            )}
            {servingWindow && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-0.5 text-[11px] font-semibold text-ink-700 tabular-nums">
                <Clock className="size-3 text-brand-green-dark" aria-hidden />
                {servingWindow}
              </span>
            )}
          </div>
        )}
        <p className="flex items-center gap-1.5 text-sm font-medium text-brand-green-dark">
          <MapPin className="size-4 shrink-0" aria-hidden />
          {[bean.region, bean.origin_country].filter(Boolean).join(', ')}
        </p>
        <h3 className={cn('mt-1 font-display font-bold sm:mt-1.5', horizontal ? 'text-xl sm:text-3xl' : 'text-lg sm:text-xl')}>
          {bean.name}
        </h3>
        {(promotionText || specialNotes) && (
          <div className="mt-2.5 rounded-xl bg-leaf-50 px-3 py-2 text-xs text-brand-green-dark sm:mt-3 sm:rounded-2xl sm:px-3.5 sm:py-2.5">
            {promotionText && <p className="font-semibold">{promotionText}</p>}
            {specialNotes && <p className={cn(promotionText && 'mt-0.5', 'text-ink-700')}>{specialNotes}</p>}
          </div>
        )}
        <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:mt-3.5 sm:gap-x-4 sm:gap-y-1.5 sm:text-sm">
          {bean.processing_method && (<><dt className="text-ink-500">Process</dt><dd className="text-right font-medium">{bean.processing_method}</dd></>)}
          {bean.elevation && (<><dt className="text-ink-500">Elevation</dt><dd className="text-right font-medium">{bean.elevation}</dd></>)}
          {bean.variety && (<><dt className="text-ink-500">Variety</dt><dd className="text-right font-medium">{bean.variety}</dd></>)}
          {bean.producer && (<><dt className="text-ink-500">Roast / Producer</dt><dd className="text-right font-medium">{bean.producer}</dd></>)}
        </dl>
        {notes.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-3 sm:pt-4">
            {notes.map((n) => <Badge key={n} tone="green" className="px-2 py-0.5 text-[10px] sm:px-2.5 sm:text-[11px]">{n}</Badge>)}
          </div>
        )}
      </div>
    </article>
  );
}
