import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Heart, Plus, Search, Trash2, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, EmptyState, Skeleton, SmartImage } from '@/components/ui/primitives';
import { useFavorites, useRemoveFavorite } from '@/lib/customerQueries';
import { useCart } from '@/context/CartContext';
import { assetUrl } from '@/lib/api';
import { formatPrice } from '@/lib/utils';

export default function FavoritesPage() {
  const { data: favorites = [], isLoading } = useFavorites();
  const removeFav = useRemoveFavorite();
  const { addItem, openDrawer } = useCart();
  const [search, setSearch] = useState('');
  const [addedId, setAddedId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return favorites;
    return favorites.filter(
      ({ product }) =>
        product.name.toLowerCase().includes(q) ||
        (product.category_name ?? '').toLowerCase().includes(q),
    );
  }, [favorites, search]);

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-72 rounded-3xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Seo title="Favorites" path="/account/favorites" />

      <div className="rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-2xl font-bold">Saved Favorites</h2>
              {favorites.length > 0 && (
                <Badge tone="green" className="tabular-nums">
                  {favorites.length}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-ink-500">Quickly add your go-to drinks back to your cart.</p>
          </div>

          {favorites.length > 2 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter favorites..."
                className="h-10 w-full rounded-full border border-ink-200 bg-ink-50 pr-8 pl-9 text-sm text-brand-black placeholder:text-ink-400 focus:border-brand-green-dark focus:bg-white focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-brand-black"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {favorites.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<Heart className="size-6" />}
              title="No favorites saved yet"
              description="Tap the heart icon on any product page to save it here."
              action={<ButtonLink to="/menu">Browse Menu</ButtonLink>}
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<Search className="size-6" />}
              title="No matching favorites"
              description="Try a different keyword to find your saved item."
              action={
                <Button variant="outline" size="sm" onClick={() => setSearch('')}>
                  Clear Search
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-5 xl:grid-cols-3">
            {filtered.map(({ id, product }) => {
              const justAdded = addedId === product.id;
              return (
                <article
                  key={id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition-all hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <Link to={`/menu/${product.id}`} className="block h-full w-full">
                      <SmartImage
                        src={assetUrl(product.image_url)}
                        alt={product.name}
                        className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                      />
                    </Link>
                    <button
                      type="button"
                      aria-label={`Remove ${product.name} from favorites`}
                      disabled={removeFav.isPending}
                      onClick={() => removeFav.mutate(product.id)}
                      className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-white/90 text-ink-600 shadow-soft backdrop-blur-xs transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    {product.category_name && (
                      <p className="eyebrow text-[10px]">{product.category_name}</p>
                    )}
                    <Link
                      to={`/menu/${product.id}`}
                      className="mt-1 font-display text-lg font-bold text-brand-black hover:text-brand-green-dark"
                    >
                      {product.name}
                    </Link>
                    <p className="mt-1 font-bold text-brand-green-dark tabular-nums">
                      {formatPrice(product.price)}
                    </p>
                    <div className="mt-auto pt-4">
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={async () => {
                          await addItem({ ...product, is_available: true }, 1);
                          setAddedId(product.id);
                          openDrawer();
                          window.setTimeout(() => setAddedId((prev) => (prev === product.id ? null : prev)), 1500);
                        }}
                      >
                        {justAdded ? (
                          <>
                            <Check className="size-4" aria-hidden /> Added!
                          </>
                        ) : (
                          <>
                            <Plus className="size-4" aria-hidden /> Add to Cart
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
