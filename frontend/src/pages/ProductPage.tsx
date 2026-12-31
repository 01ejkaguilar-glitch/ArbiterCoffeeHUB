import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Coffee,
  Flame,
  Heart,
  MapPin,
  Minus,
  Phone,
  Plus,
  Scale,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ProductCard } from '@/components/Cards';
import { Button, ButtonLink, buttonClasses } from '@/components/ui/Button';
import { Badge, EmptyState, SectionHeading, Skeleton, SmartImage } from '@/components/ui/primitives';
import { isBestSellerProduct } from '@/data/brandStory';
import { useContactInfo, useProduct, useProducts, useRecipe } from '@/lib/queries';
import { useFavorites, useToggleFavorite } from '@/lib/customerQueries';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { DEFAULT_CONTACT, toTelHref } from '@/config/brand';
import { assetUrl } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';

function extractCustomizationLabels(raw: unknown): string[] {
  if (!raw) return [];
  if (typeof raw === 'string') {
    try {
      return extractCustomizationLabels(JSON.parse(raw));
    } catch {
      return raw.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  if (Array.isArray(raw)) {
    return raw.flatMap((item) => {
      if (typeof item === 'string') return [item];
      if (item && typeof item === 'object' && 'name' in item) return [String((item as { name: unknown }).name)];
      return [];
    });
  }
  if (typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>).map(([key, val]) => {
      const cleanKey = key.replace(/_/g, ' ');
      if (Array.isArray(val)) return `${cleanKey}: ${val.join(', ')}`;
      return cleanKey;
    });
  }
  return [];
}

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { addItem, openDrawer } = useCart();
  const { data: product, isLoading, isError } = useProduct(id);
  const { data: recipe } = useRecipe(id);
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { data: favorites = [] } = useFavorites();
  const toggleFav = useToggleFavorite();
  const [qty, setQty] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [shared, setShared] = useState(false);

  const isFavorited = useMemo(
    () => favorites.some((f) => f.product.id === product?.id),
    [favorites, product?.id],
  );
  const { data: relatedRaw = [] } = useProducts({
    category_id: product?.category_id ?? undefined,
  });

  const related = useMemo(
    () => relatedRaw.filter((p) => String(p.id) !== String(id)).slice(0, 4),
    [relatedRaw, id],
  );

  const customizations = useMemo(
    () => extractCustomizationLabels(product?.customization_options),
    [product?.customization_options],
  );

  const hasRecipe = Boolean(
    recipe &&
      (recipe.brewing_method ||
        recipe.recommended_water_temp ||
        recipe.recommended_brew_time ||
        recipe.coffee_to_water_ratio ||
        recipe.grind_size ||
        (recipe.steps && recipe.steps.length > 0)),
  );

  const handleAdd = async () => {
    if (!product) return;
    setAdding(true);
    try {
      const ok = await addItem(product, qty, instructions);
      if (ok) {
        setAdded(true);
        openDrawer();
        window.setTimeout(() => setAdded(false), 1800);
      }
    } finally {
      setAdding(false);
    }
  };

  const handleShare = async () => {
    if (!product) return;
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text: product.description ?? undefined, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        window.setTimeout(() => setShared(false), 1800);
      }
    } catch {
      /* ignore */
    }
  };

  if (isLoading) {
    return (
      <div className="container-page pt-24 pb-20 lg:pt-36">
        <Skeleton className="mb-8 h-6 w-32" />
        <div className="grid gap-10 lg:grid-cols-2">
          <Skeleton className="aspect-square rounded-3xl" />
          <div className="space-y-4">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-28 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="container-page pt-32 pb-24">
        <Seo title="Item not found" path={`/menu/${id ?? ''}`} />
        <EmptyState
          icon={<Coffee className="size-7" />}
          title="We couldn't find that item"
          description="It may have been removed from today's menu or the link might be outdated."
          action={<ButtonLink to="/menu">Back to Menu</ButtonLink>}
        />
      </div>
    );
  }

  const available = Boolean(product.is_available);
  const lineTotal = Number(product.price) * qty;

  return (
    <>
      <Seo
        title={product.name}
        description={product.description ?? `${product.name} at Arbiter Coffee Shop, Bongabong, Oriental Mindoro.`}
        path={`/menu/${product.id}`}
      />

      <section className={cn('pt-18 lg:pt-32', available ? 'pb-24 lg:pb-16' : 'pb-14')}>
        <div className="container-page">
          <div className="mb-3 flex items-center justify-between gap-2 sm:mb-8 sm:gap-3">
            <Link
              to="/menu"
              className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-ink-700 transition-colors hover:text-brand-green-dark sm:min-h-10 sm:gap-2 sm:text-sm"
            >
              <ArrowLeft className="size-3.5 sm:size-4" aria-hidden /> Back to Menu
            </Link>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-700 hover:border-brand-green-dark hover:text-brand-green-dark sm:min-h-10 sm:px-3.5"
            >
              {shared ? <Check className="size-3.5 text-brand-green-dark" /> : <Share2 className="size-3.5" />}
              {shared ? 'Link Copied' : 'Share'}
            </button>
          </div>

          <div className="grid items-start gap-4 sm:gap-8 lg:grid-cols-12 lg:gap-14">
            <div className="relative overflow-hidden rounded-2xl shadow-soft ring-1 ring-ink-100 sm:rounded-3xl lg:col-span-6">
              <SmartImage
                src={assetUrl(product.image_url)}
                alt={product.name}
                label={product.category?.name ?? 'Signature Craft'}
                className="aspect-4/3 max-h-72 w-full sm:max-h-none sm:aspect-square"
              />
              {available &&
                (product.is_effective_best_seller ??
                  product.is_best_seller ??
                  isBestSellerProduct(product.name)) && (
                  <Badge className="absolute top-3 left-3 bg-amber-400 text-brand-black shadow-xs ring-amber-500/40 sm:top-4 sm:left-4">
                    <Star className="size-3.5 fill-brand-black" aria-hidden /> Best Seller
                  </Badge>
                )}
              {!available && (
                <div className="absolute inset-0 flex items-center justify-center bg-brand-black/60 backdrop-blur-xs">
                  <Badge tone="dark" className="px-4 py-1.5 text-sm">Currently Sold Out</Badge>
                </div>
              )}
              <button
                type="button"
                disabled={toggleFav.isPending}
                aria-label={isFavorited ? 'Remove from favorites' : 'Save to favorites'}
                aria-pressed={isFavorited}
                onClick={() => {
                  if (!isAuthenticated) {
                    openAuthModal('login');
                    return;
                  }
                  toggleFav.mutate(product.id);
                }}
                className={cn(
                  'absolute top-4 right-4 flex size-11 items-center justify-center rounded-full bg-white/90 shadow-soft backdrop-blur-xs transition-all hover:scale-105',
                  isFavorited ? 'text-red-600' : 'text-ink-700 hover:text-red-600',
                )}
              >
                <Heart className={cn('size-5', isFavorited && 'fill-current')} />
              </button>
            </div>

            <div className="lg:col-span-6">
              {product.category && <p className="eyebrow mb-2.5">{product.category.name}</p>}
              <h1 className="text-3xl font-bold text-brand-black sm:text-5xl">{product.name}</h1>
              <p className="mt-3 font-display text-3xl font-bold text-brand-green-dark tabular-nums">
                {formatPrice(product.price)}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <Badge tone={available ? 'green' : 'muted'}>
                  {available ? 'Available Today' : 'Sold Out'}
                </Badge>
                <Badge tone="muted">Dine-in</Badge>
                <Badge tone="muted">Take-out</Badge>
                <Badge tone="muted">Delivery</Badge>
              </div>

              {product.description && (
                <p className="mt-5 text-base leading-relaxed text-ink-700 sm:text-lg">
                  {product.description}
                </p>
              )}

              {customizations.length > 0 && (
                <div className="mt-6 rounded-2xl border border-ink-100 bg-ink-50 p-4 sm:p-5">
                  <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.15em] text-ink-600">
                    Customization Options
                  </h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {customizations.map((opt) => (
                      <Badge key={opt} tone="green" className="capitalize">
                        {opt}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {available && (
                <div className="mt-4 space-y-3 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:mt-6 sm:space-y-4 sm:rounded-3xl sm:p-5">
                  <div>
                    <label htmlFor="special-instructions" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-600 sm:mb-1.5">
                      Special Instructions <span className="font-normal text-ink-400">(optional)</span>
                    </label>
                    <input
                      id="special-instructions"
                      type="text"
                      maxLength={500}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g. Less ice, oat milk, half sweet"
                      className="h-9 w-full rounded-xl border border-ink-200 bg-ink-50 px-3 text-xs text-brand-black placeholder:text-ink-400 focus:border-brand-green-dark focus:bg-white focus:outline-none sm:h-11 sm:px-4 sm:text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <div className="flex items-center gap-1 rounded-full border border-ink-200 bg-ink-50 p-0.5 sm:p-1">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="flex size-8 items-center justify-center rounded-full text-brand-black transition-colors hover:bg-white sm:size-10"
                      >
                        <Minus className="size-3.5 sm:size-4" />
                      </button>
                      <span className="min-w-8 text-center text-sm font-bold tabular-nums sm:min-w-9 sm:text-base">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(99, q + 1))}
                        aria-label="Increase quantity"
                        className="flex size-8 items-center justify-center rounded-full text-brand-black transition-colors hover:bg-white sm:size-10"
                      >
                        <Plus className="size-3.5 sm:size-4" />
                      </button>
                    </div>

                    <Button
                      size="lg"
                      loading={adding}
                      className="flex-1"
                      onClick={() => void handleAdd()}
                    >
                      {added ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
                      {added ? 'Added to Cart' : `Add to Cart · ${formatPrice(lineTotal)}`}
                    </Button>
                  </div>
                </div>
              )}

              <div className="mt-3.5 flex flex-wrap gap-2 sm:mt-5 sm:gap-2.5">
                <a href={toTelHref(contact.phone)} className={buttonClasses(available ? 'outline' : 'primary', 'sm')}>
                  <Phone className="size-3.5 sm:size-4" aria-hidden /> Order by Phone ({contact.phone})
                </a>
                <ButtonLink to="/visit" variant="ghost" size="sm">
                  <MapPin className="size-3.5 sm:size-4" aria-hidden /> Visit the Café
                </ButtonLink>
              </div>
            </div>
          </div>

          {hasRecipe && recipe && (
            <div className="mt-7 rounded-2xl border border-brand-green/20 bg-leaf-50/70 p-3.5 sm:mt-14 sm:rounded-3xl sm:p-10">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-brand-green-dark text-white sm:size-10">
                  <Sparkles className="size-4 sm:size-5" aria-hidden />
                </span>
                <div>
                  <p className="eyebrow">Barista Notes</p>
                  <h2 className="font-display text-xl font-bold sm:text-2xl">Brewing Guide</h2>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-4 lg:grid-cols-5">
                {recipe.brewing_method && (
                  <div className="rounded-xl bg-white p-3 shadow-soft sm:rounded-2xl sm:p-4">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                      <Coffee className="size-3.5 text-brand-green" /> Method
                    </dt>
                    <dd className="mt-1.5 text-sm font-bold text-brand-black">{recipe.brewing_method}</dd>
                  </div>
                )}
                {recipe.recommended_water_temp && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                      <Flame className="size-3.5 text-brand-green" /> Water Temp
                    </dt>
                    <dd className="mt-1.5 text-sm font-bold text-brand-black">{recipe.recommended_water_temp}</dd>
                  </div>
                )}
                {recipe.recommended_brew_time && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                      <Clock className="size-3.5 text-brand-green" /> Brew Time
                    </dt>
                    <dd className="mt-1.5 text-sm font-bold text-brand-black">{recipe.recommended_brew_time}</dd>
                  </div>
                )}
                {recipe.coffee_to_water_ratio && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                      <Scale className="size-3.5 text-brand-green" /> Ratio
                    </dt>
                    <dd className="mt-1.5 text-sm font-bold text-brand-black">{recipe.coffee_to_water_ratio}</dd>
                  </div>
                )}
                {recipe.grind_size && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">Grind</dt>
                    <dd className="mt-1.5 text-sm font-bold text-brand-black">{recipe.grind_size}</dd>
                  </div>
                )}
              </dl>

              {recipe.steps && recipe.steps.length > 0 && (
                <ol className="mt-6 grid gap-2.5 sm:grid-cols-2">
                  {recipe.steps.map((step, index) => (
                    <li key={index} className="flex gap-3 rounded-2xl bg-white p-4 text-sm text-ink-700 shadow-soft">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-xs font-bold text-white tabular-nums">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section className="section bg-ink-50">
          <div className="container-page">
            <SectionHeading eyebrow="Pair or explore" title="You might also like" />
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Sticky Mobile Add-to-Cart Bar */}
      {available && (
        <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-ink-100 bg-white/95 px-4 py-3 shadow-lift backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink-500">{qty}× {product.name}</p>
              <p className="font-display text-lg font-bold text-brand-green-dark tabular-nums">
                {formatPrice(lineTotal)}
              </p>
            </div>
            <Button size="md" loading={adding} className="ml-auto shrink-0" onClick={() => void handleAdd()}>
              {added ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
              {added ? 'Added!' : 'Add to Cart'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
