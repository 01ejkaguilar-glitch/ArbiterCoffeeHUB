import { Link } from 'react-router-dom';
import { Heart, Plus, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState, Skeleton, SmartImage } from '@/components/ui/primitives';
import { useFavorites, useRemoveFavorite } from '@/lib/customerQueries';
import { useCart } from '@/context/CartContext';
import { assetUrl } from '@/lib/api';
import { formatPrice } from '@/lib/utils';

export default function FavoritesPage() {
  const { data: favorites = [], isLoading } = useFavorites();
  const removeFav = useRemoveFavorite();
  const { addItem, openDrawer } = useCart();

  if (isLoading) {
    return (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-3xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Seo title="Favorites" path="/account/favorites" />

      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <h2 className="font-display text-2xl font-bold">Saved Favorites</h2>
        <p className="mt-1 text-sm text-ink-500">Quickly add your go-to drinks back to your cart.</p>

        {favorites.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<Heart className="size-6" />}
              title="No favorites saved yet"
              description="Tap the heart icon on any product page to save it here."
              action={<ButtonLink to="/menu">Browse Menu</ButtonLink>}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {favorites.map(({ id, product }) => (
              <article key={id} className="flex flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-soft">
                <Link to={`/menu/${product.id}`} className="aspect-[4/3] overflow-hidden">
                  <SmartImage src={assetUrl(product.image_url)} alt={product.name} className="h-full w-full" />
                </Link>
                <div className="flex flex-1 flex-col p-5">
                  {product.category_name && <p className="eyebrow text-[10px]">{product.category_name}</p>}
                  <Link to={`/menu/${product.id}`} className="mt-1 font-display text-lg font-bold text-brand-black hover:text-brand-green-dark">
                    {product.name}
                  </Link>
                  <p className="mt-1 font-bold text-brand-green-dark">{formatPrice(product.price)}</p>
                  <div className="mt-auto flex items-center gap-2 pt-4">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={async () => {
                        await addItem({ ...product, is_available: true }, 1);
                        openDrawer();
                      }}
                    >
                      <Plus className="size-4" aria-hidden /> Add to Cart
                    </Button>
                    <button
                      type="button"
                      aria-label={`Remove ${product.name} from favorites`}
                      disabled={removeFav.isPending}
                      onClick={() => removeFav.mutate(product.id)}
                      className="flex size-9 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
