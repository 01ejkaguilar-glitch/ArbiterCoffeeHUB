import { useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, MapPin, Plus } from 'lucide-react';
import type { CoffeeBean, Product } from '@/types/api';
import { assetUrl } from '@/lib/api';
import { formatPrice } from '@/lib/utils';
import { Badge, SmartImage } from '@/components/ui/primitives';
import { useCart } from '@/context/CartContext';

const isFood = (p: Product) => /food|pastr|snack|meal|sandwich|cake|bread|dessert/i.test(p.category?.name ?? '');

export function ProductCard({ product }: { product: Product }) {
  const available = Boolean(product.is_available);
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
      className="group flex h-full flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-transparent hover:shadow-lift"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <SmartImage
          src={assetUrl(product.image_url)}
          alt={product.name}
          kind={isFood(product) ? 'food' : 'coffee'}
          label={product.category?.name}
          className="h-full w-full transition-transform duration-500 group-hover:scale-105"
        />
        {!available && (
          <div className="absolute inset-0 flex items-center justify-center bg-brand-black/55">
            <Badge tone="dark">Sold out</Badge>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        {product.category && <p className="eyebrow mb-1.5 text-[10px]">{product.category.name}</p>}
        <h3 className="font-display text-lg font-bold leading-snug text-brand-black">{product.name}</h3>
        {product.description && <p className="mt-1.5 line-clamp-2 text-sm text-ink-500">{product.description}</p>}
        <div className="mt-auto flex items-center justify-between pt-4">
          <span className="text-lg font-bold text-brand-green-dark">{formatPrice(product.price)}</span>
          {available ? (
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={adding}
              aria-label={`Add ${product.name} to cart`}
              className="flex size-10 items-center justify-center rounded-full bg-leaf-50 text-brand-green-dark transition-colors hover:bg-brand-green-dark hover:text-white disabled:opacity-60"
            >
              {justAdded ? <Check className="size-4" /> : <Plus className="size-4" />}
            </button>
          ) : (
            <span className="flex size-10 items-center justify-center rounded-full bg-ink-100 text-ink-500" aria-hidden>
              <ArrowUpRight className="size-4" />
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function BeanCard({ bean }: { bean: CoffeeBean }) {
  const notes = (bean.tasting_notes ?? '').split(/[,;•]/).map((n) => n.trim()).filter(Boolean).slice(0, 3);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-ink-100 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
      <div className="relative aspect-[16/10] overflow-hidden">
        <SmartImage src={assetUrl(bean.image_url)} alt={bean.name} kind="bean" label={bean.origin_country} className="h-full w-full transition-transform duration-500 group-hover:scale-105" />
        {bean.is_featured && <Badge tone="dark" className="absolute top-4 left-4 bg-brand-black/85 backdrop-blur-xs">★ Featured</Badge>}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <p className="flex items-center gap-1.5 text-sm font-medium text-brand-green-dark">
          <MapPin className="size-4" aria-hidden />
          {[bean.region, bean.origin_country].filter(Boolean).join(', ')}
        </p>
        <h3 className="mt-2 font-display text-xl font-bold">{bean.name}</h3>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {bean.processing_method && (<><dt className="text-ink-500">Process</dt><dd className="text-right font-medium">{bean.processing_method}</dd></>)}
          {bean.elevation && (<><dt className="text-ink-500">Elevation</dt><dd className="text-right font-medium">{bean.elevation}</dd></>)}
          {bean.variety && (<><dt className="text-ink-500">Variety</dt><dd className="text-right font-medium">{bean.variety}</dd></>)}
          {bean.producer && (<><dt className="text-ink-500">Roast / Producer</dt><dd className="text-right font-medium">{bean.producer}</dd></>)}
        </dl>
        {notes.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-2 pt-5">
            {notes.map((n) => <Badge key={n} tone="green">{n}</Badge>)}
          </div>
        )}
      </div>
    </article>
  );
}
