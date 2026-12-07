import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, Coffee, Flame, Heart, MapPin, Minus, Phone, Plus, Scale, ShoppingBag, Sparkles } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ProductCard } from '@/components/Cards';
import { Button, ButtonLink, buttonClasses } from '@/components/ui/Button';
import { Badge, EmptyState, SectionHeading, Skeleton, SmartImage } from '@/components/ui/primitives';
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
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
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

  if (isLoading) {
    return (
      <div className="container-page pt-28 pb-20 lg:pt-36">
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

  return (
    <>
      <Seo
        title={product.name}
        description={product.description ?? `${product.name} at Arbiter Coffee Hub, Bongabong, Oriental Mindoro.`}
        path={`/menu/${product.id}`}
      />

      <section className="pt-28 pb-16 lg:pt-36">
        <div className="container-page">
          <Link
            to="/menu"
            className="mb-8 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-700 transition-colors hover:text-brand-green-dark"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back to Menu
          </Link>

          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="relative overflow-hidden rounded-3xl shadow-soft ring-1 ring-ink-100 lg:col-span-6">
              <SmartImage
                src={assetUrl(product.image_url)}
                alt={product.name}
                label={product.category?.name ?? 'Signature Craft'}
                className="aspect-[4/3] w-full sm:aspect-square"
              />
              {!available && (
                <div className="absolute inset-0 flex items-center justify-center bg-brand-black/60">
                  <Badge tone="dark" className="px-4 py-1.5 text-sm">Currently Sold Out</Badge>
                </div>
              )}
            </div>

            <div className="lg:col-span-6">
              {product.category && <p className="eyebrow mb-3">{product.category.name}</p>}
              <h1 className="text-4xl font-bold text-brand-black sm:text-5xl">{product.name}</h1>
              <p className="mt-4 text-3xl font-bold text-brand-green-dark">{formatPrice(product.price)}</p>

              <div className="mt-5 flex flex-wrap gap-2">
                <Badge tone={available ? 'green' : 'muted'}>
                  {available ? 'Available Today' : 'Sold Out'}
                </Badge>
                <Badge tone="muted">Dine-in</Badge>
                <Badge tone="muted">Take-out</Badge>
                <Badge tone="muted">Delivery</Badge>
              </div>

              {product.description && (
                <p className="mt-6 text-base leading-relaxed text-ink-700 sm:text-lg">
                  {product.description}
                </p>
              )}

              {customizations.length > 0 && (
                <div className="mt-8 rounded-2xl bg-ink-50 p-5">
                  <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.15em] text-ink-700">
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

              <div className="mt-8 space-y-4">
                {available && (
                  <>
                    <div>
                      <label htmlFor="special-instructions" className="mb-1.5 block text-sm font-medium text-ink-700">
                        Special instructions <span className="text-ink-500">(optional)</span>
                      </label>
                      <input
                        id="special-instructions"
                        type="text"
                        maxLength={500}
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        placeholder="e.g. Less ice, oat milk, half sweet"
                        className="h-11 w-full rounded-xl border border-ink-200 bg-white px-4 text-sm text-brand-black placeholder:text-ink-300 focus:border-brand-green-dark focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1 rounded-full border border-ink-200 bg-ink-50 p-1">
                        <button
                          type="button"
                          onClick={() => setQty((q) => Math.max(1, q - 1))}
                          aria-label="Decrease quantity"
                          className="flex size-10 items-center justify-center rounded-full text-brand-black hover:bg-white"
                        >
                          <Minus className="size-4" />
                        </button>
                        <span className="min-w-8 text-center text-base font-bold">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty((q) => Math.min(99, q + 1))}
                          aria-label="Increase quantity"
                          className="flex size-10 items-center justify-center rounded-full text-brand-black hover:bg-white"
                        >
                          <Plus className="size-4" />
                        </button>
                      </div>

                      <Button
                        size="lg"
                        loading={adding}
                        className="flex-1 sm:flex-initial"
                        onClick={async () => {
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
                        }}
                      >
                        {added ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
                        {added ? 'Added to Cart' : `Add to Cart · ${formatPrice(Number(product.price) * qty)}`}
                      </Button>

                      <button
                        type="button"
                        disabled={toggleFav.isPending}
                        aria-label={isFavorited ? 'Remove from favorites' : 'Save to favorites'}
                        aria-pressed={isFavorited}
                        onClick={() => {
                          if (!isAuthenticated) {
                            navigate(`/login?next=${encodeURIComponent(`/menu/${product.id}`)}`);
                            return;
                          }
                          toggleFav.mutate(product.id);
                        }}
                        className={cn(
                          'flex size-12 items-center justify-center rounded-full border transition-colors',
                          isFavorited
                            ? 'border-red-200 bg-red-50 text-red-600'
                            : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green-dark hover:text-brand-green-dark',
                        )}
                      >
                        <Heart className={cn('size-5', isFavorited && 'fill-current')} />
                      </button>
                    </div>
                  </>
                )}

                <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                  <a href={toTelHref(contact.phone)} className={buttonClasses(available ? 'outline' : 'primary', 'md')}>
                    <Phone className="size-4" aria-hidden /> Order by Phone ({contact.phone})
                  </a>
                  <ButtonLink to="/visit" variant="ghost" size="md">
                    <MapPin className="size-4" aria-hidden /> Visit the Café
                  </ButtonLink>
                </div>
              </div>
            </div>
          </div>

          {hasRecipe && recipe && (
            <div className="mt-14 rounded-3xl border border-ink-100 bg-leaf-50/70 p-6 sm:p-10">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-brand-green-dark text-white">
                  <Sparkles className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="eyebrow">Barista Notes</p>
                  <h2 className="font-display text-2xl font-bold">Brewing Guide</h2>
                </div>
              </div>

              <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {recipe.brewing_method && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                      <Coffee className="size-3.5 text-brand-green" /> Method
                    </dt>
                    <dd className="mt-1.5 font-semibold text-brand-black">{recipe.brewing_method}</dd>
                  </div>
                )}
                {recipe.recommended_water_temp && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                      <Flame className="size-3.5 text-brand-green" /> Water Temp
                    </dt>
                    <dd className="mt-1.5 font-semibold text-brand-black">{recipe.recommended_water_temp}</dd>
                  </div>
                )}
                {recipe.recommended_brew_time && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                      <Clock className="size-3.5 text-brand-green" /> Brew Time
                    </dt>
                    <dd className="mt-1.5 font-semibold text-brand-black">{recipe.recommended_brew_time}</dd>
                  </div>
                )}
                {recipe.coffee_to_water_ratio && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                      <Scale className="size-3.5 text-brand-green" /> Ratio
                    </dt>
                    <dd className="mt-1.5 font-semibold text-brand-black">{recipe.coffee_to_water_ratio}</dd>
                  </div>
                )}
                {recipe.grind_size && (
                  <div className="rounded-2xl bg-white p-4 shadow-soft">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-ink-500">Grind</dt>
                    <dd className="mt-1.5 font-semibold text-brand-black">{recipe.grind_size}</dd>
                  </div>
                )}
              </dl>

              {recipe.steps && recipe.steps.length > 0 && (
                <ol className="mt-6 space-y-2.5">
                  {recipe.steps.map((step, index) => (
                    <li key={index} className="flex gap-3 rounded-2xl bg-white p-4 text-sm text-ink-700 shadow-soft">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-xs font-bold text-white">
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
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
