import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Coffee,
  ImagePlus,
  Leaf,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Badge, EmptyState, Skeleton, SmartImage } from '@/components/ui/primitives';
import {
  useAdminAnnouncements,
  useAdminBeans,
  useAdminCategories,
  useAdminProducts,
} from '@/lib/manageQueries';
import { assetUrl, deleteData, errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';
import type { Product } from '@/types/api';

type Tab = 'products' | 'categories' | 'beans' | 'announcements';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;

export default function AdminCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('products');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<string>('all');
  const [prodAvailFilter, setProdAvailFilter] = useState<'all' | 'available' | 'sold_out'>('all');
  const [showProdForm, setShowProdForm] = useState(false);
  const [showCatForm, setShowCatForm] = useState(false);
  const [showBeanForm, setShowBeanForm] = useState(false);
  const [showAnnForm, setShowAnnForm] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const { data: products = [], isLoading: loadingProducts } = useAdminProducts();
  const { data: categories = [] } = useAdminCategories();
  const { data: beans = [] } = useAdminBeans();
  const { data: announcements = [] } = useAdminAnnouncements();

  const [prodForm, setProdForm] = useState({ name: '', description: '', price: 150, category_id: '', stock_quantity: 50 });
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [catForm, setCatForm] = useState({ name: '', description: '', sort_order: 0 });
  const [beanForm, setBeanForm] = useState({ name: '', origin_country: 'Philippines', region: '', tasting_notes: '', stock_quantity: 20, is_featured: false });
  const [annForm, setAnnForm] = useState({ title: '', content: '', category: 'promo' as 'promo' | 'event' | 'news' | 'update', is_published: true });

  useEffect(() => {
    if (categories.length > 0 && !prodForm.category_id) {
      setProdForm((f) => ({ ...f, category_id: String(categories[0].id) }));
    }
  }, [categories, prodForm.category_id]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCatFilter !== 'all' && String(p.category_id ?? p.category?.id ?? '') !== prodCatFilter) return false;
      if (prodAvailFilter === 'available' && !p.is_available) return false;
      if (prodAvailFilter === 'sold_out' && p.is_available) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.description ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, prodSearch, prodCatFilter, prodAvailFilter]);

  const clearSelectedImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      clearSelectedImage();
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Image must be in JPEG, PNG, GIF, or WebP format.');
      clearSelectedImage();
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError('Image size cannot exceed 2MB.');
      clearSelectedImage();
      return;
    }
    setError(null);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const startEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setProdForm({
      name: product.name,
      description: product.description ?? '',
      price: Number(product.price) || 0,
      category_id: String(product.category_id ?? product.category?.id ?? categories[0]?.id ?? ''),
      stock_quantity: Number(product.stock_quantity ?? 0),
    });
    setExistingImageUrl(product.image_url ?? null);
    clearSelectedImage();
    setShowProdForm(true);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditProduct = () => {
    setEditingProductId(null);
    setExistingImageUrl(null);
    setShowProdForm(false);
    clearSelectedImage();
    setProdForm((f) => ({
      name: '',
      description: '',
      price: 150,
      category_id: f.category_id || (categories[0]?.id ? String(categories[0].id) : ''),
      stock_quantity: 50,
    }));
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = prodForm.name.trim();
    const trimmedDescription = prodForm.description.trim();
    if (trimmedName.length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!prodForm.category_id) {
      setError('Please select a category.');
      return;
    }
    if (!trimmedDescription) {
      setError('Product description is required.');
      return;
    }
    if (prodForm.price < 0) {
      setError('Price cannot be negative.');
      return;
    }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('name', trimmedName);
      formData.append('description', trimmedDescription);
      formData.append('price', String(prodForm.price));
      formData.append('category_id', String(Number(prodForm.category_id)));
      formData.append('stock_quantity', String(prodForm.stock_quantity));
      if (imageFile) {
        formData.append('image', imageFile);
      }

      if (editingProductId === null) {
        formData.append('is_available', '1');
        await postData('/products', formData);
      } else {
        formData.append('_method', 'PUT');
        await postData(`/products/${editingProductId}`, formData);
      }

      cancelEditProduct();
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleProductAvailability = async (id: number, current: boolean | number) => {
    setError(null);
    try {
      await putData(`/products/${id}`, { is_available: !current });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleDelete = async (endpoint: string, keys: string[][]) => {
    setError(null);
    try {
      await deleteData(endpoint);
      setConfirmDeleteKey(null);
      for (const key of keys) {
        await queryClient.invalidateQueries({ queryKey: key });
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/categories', { ...catForm, is_active: true });
      setCatForm({ name: '', description: '', sort_order: 0 });
      setShowCatForm(false);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'categories'] });
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBean = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/admin/coffee-beans', beanForm);
      setBeanForm((b) => ({ ...b, name: '', region: '', tasting_notes: '' }));
      setShowBeanForm(false);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'beans'] });
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/announcements', {
        ...annForm,
        published_at: new Date().toISOString(),
      });
      setAnnForm({ title: '', content: '', category: 'promo', is_published: true });
      setShowAnnForm(false);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'announcements'] });
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: Tab; label: string; count: number; Icon: typeof Coffee }> = [
    { id: 'products', label: 'Products', count: products.length, Icon: Coffee },
    { id: 'categories', label: 'Categories', count: categories.length, Icon: Tag },
    { id: 'beans', label: 'Coffee Beans', count: beans.length, Icon: Leaf },
    { id: 'announcements', label: 'Announcements', count: announcements.length, Icon: Megaphone },
  ];

  const availableCount = useMemo(() => products.filter((p) => p.is_available).length, [products]);
  const soldOutCount = products.length - availableCount;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <Seo title="Admin Catalog CRUD" path="/manage/admin/catalog" />

      {/* Tab Bar */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {tabs.map(({ id, label, count, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setConfirmDeleteKey(null);
              }}
              className={cn(
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors sm:h-11 sm:text-sm',
                active
                  ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-xs'
                  : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50',
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              <span>{label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  active ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Products Tab */}
      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
              <input
                type="search"
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
                placeholder="Search products..."
                className="h-10 w-full rounded-full border border-ink-200 bg-white pr-8 pl-9 text-sm focus:border-brand-green-dark focus:outline-none"
              />
              {prodSearch && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setProdSearch('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-brand-black"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-xs font-semibold">
                {(
                  [
                    ['all', `All (${products.length})`],
                    ['available', `Live (${availableCount})`],
                    ['sold_out', `Out (${soldOutCount})`],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProdAvailFilter(k)}
                    className={cn(
                      'rounded-full px-3 py-1.5 transition-colors',
                      prodAvailFilter === k ? 'bg-white text-brand-black shadow-xs' : 'text-ink-500 hover:text-brand-black',
                    )}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                variant={showProdForm ? 'outline' : 'primary'}
                onClick={() => (showProdForm ? cancelEditProduct() : setShowProdForm(true))}
              >
                {showProdForm ? (
                  <>
                    <X className="size-4" /> Close Form
                  </>
                ) : (
                  <>
                    <Plus className="size-4" /> Add Product
                  </>
                )}
              </Button>
            </div>
          </div>

          {categories.length > 0 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setProdCatFilter('all')}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  prodCatFilter === 'all'
                    ? 'border-brand-black bg-brand-black text-white'
                    : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                All Categories
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setProdCatFilter(String(c.id))}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                    prodCatFilter === String(c.id)
                      ? 'border-brand-black bg-brand-black text-white'
                      : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          {showProdForm && (
            <form onSubmit={handleSubmitProduct} className="space-y-4 rounded-3xl border border-ink-200 bg-white p-5 shadow-soft sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-xl font-bold">{editingProductId ? 'Edit Product' : 'Add Product'}</h2>
                <Button type="button" variant="ghost" size="sm" onClick={cancelEditProduct}>
                  Cancel
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Name" required>{(p) => <Input {...p} required minLength={2} value={prodForm.name} onChange={(e) => setProdForm((f) => ({ ...f, name: e.target.value }))} />}</Field>
                <Field label="Category" required>
                  {(p) => (
                    <Select {...p} required value={prodForm.category_id} onChange={(e) => setProdForm((f) => ({ ...f, category_id: e.target.value }))}>
                      <option value="">Select category...</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label="Price (₱)" required>{(p) => <Input {...p} required type="number" min={0} step="0.01" value={prodForm.price} onChange={(e) => setProdForm((f) => ({ ...f, price: Number(e.target.value) }))} />}</Field>
                <Field label="Stock">{(p) => <Input {...p} type="number" min={0} value={prodForm.stock_quantity} onChange={(e) => setProdForm((f) => ({ ...f, stock_quantity: Number(e.target.value) }))} />}</Field>
              </div>
              <Field label="Description" required>{(p) => <Input {...p} required value={prodForm.description} onChange={(e) => setProdForm((f) => ({ ...f, description: e.target.value }))} />}</Field>
              <div className="space-y-2">
                <label htmlFor="product-image-upload" className="block text-sm font-medium text-ink-800">
                  Product Image
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-ink-200 bg-ink-50">
                    {imagePreview ? (
                      <img src={imagePreview} alt={prodForm.name || 'Selected product preview'} className="h-full w-full object-cover" />
                    ) : editingProductId !== null && existingImageUrl ? (
                      <SmartImage src={assetUrl(existingImageUrl)} alt={prodForm.name || 'Product preview'} className="h-full w-full" />
                    ) : (
                      <ImagePlus className="size-6 text-ink-400" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <input
                      ref={fileInputRef}
                      id="product-image-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      onChange={handleImageChange}
                      className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-full file:border file:border-ink-200 file:bg-white file:px-4 file:py-2 file:text-xs file:font-semibold file:text-ink-700 hover:file:bg-ink-50"
                    />
                    <p className="text-xs text-ink-500">JPEG, PNG, GIF, or WebP · Max 2 MB</p>
                    {imageFile && (
                      <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-ink-100 px-3 py-1 text-xs text-ink-700">
                        <span className="truncate">{imageFile.name}</span>
                        <button
                          type="button"
                          onClick={clearSelectedImage}
                          aria-label="Clear selected image"
                          className="rounded-full p-0.5 text-ink-500 hover:text-red-600"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <Button type="submit" size="sm" loading={busy}>
                <Plus className="size-4" /> {editingProductId ? 'Save Changes' : 'Create Product'}
              </Button>
            </form>
          )}

          {loadingProducts ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-3xl" />)}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              icon={<Coffee className="size-6" />}
              title="No matching products"
              description="Try clearing your search or category filters."
              action={
                <Button variant="outline" size="sm" onClick={() => { setProdSearch(''); setProdCatFilter('all'); setProdAvailFilter('all'); }}>
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((p) => {
                const delKey = `prod-${p.id}`;
                const confirming = confirmDeleteKey === delKey;
                return (
                  <article
                    key={p.id}
                    className={cn(
                      'flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-soft transition-colors sm:rounded-3xl',
                      p.is_available ? 'border-ink-100' : 'border-amber-200/80 bg-amber-50/20',
                    )}
                  >
                    <div>
                      <div className="relative">
                        <SmartImage src={assetUrl(p.image_url)} alt={p.name} className="aspect-[4/3] w-full" />
                        <span
                          className={cn(
                            'absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs',
                            p.is_available ? 'bg-brand-green-dark text-white' : 'bg-brand-black/85 text-white',
                          )}
                        >
                          {p.is_available ? 'Live' : 'Out'}
                        </span>
                      </div>
                      <div className="p-3 sm:p-4">
                        <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                          {p.category?.name ?? 'Uncategorized'}
                        </p>
                        <h3 className="mt-0.5 line-clamp-1 font-display text-base font-bold sm:text-lg">{p.name}</h3>
                        <p className="mt-0.5 text-sm font-bold text-brand-green-dark tabular-nums">
                          {formatPrice(p.price)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-ink-100 p-3 pt-2.5 sm:p-4 sm:pt-3">
                      {confirming ? (
                        <div className="flex items-center justify-between gap-1.5 rounded-xl bg-red-50 px-2.5 py-1.5 text-[11px]">
                          <span className="font-semibold text-red-800">Delete?</span>
                          <div className="flex gap-1">
                            <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-md bg-white px-2 py-0.5 font-semibold text-ink-700">No</button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(`/products/${p.id}`, [['manage', 'admin', 'products'], ['products'], ['recommendations']])}
                              className="rounded-md bg-red-600 px-2 py-0.5 font-semibold text-white"
                            >
                              Yes
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void toggleProductAvailability(p.id, p.is_available)}
                            className={cn(
                              'h-8 flex-1 rounded-full px-2 text-[11px] font-semibold transition-colors',
                              p.is_available
                                ? 'border border-ink-200 bg-ink-50 text-ink-700 hover:bg-amber-50 hover:text-amber-800'
                                : 'bg-brand-green-dark text-white hover:bg-brand-green',
                            )}
                          >
                            {p.is_available ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditProduct(p)}
                            aria-label="Edit product"
                            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            aria-label="Delete product"
                            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Categories Tab */}
      {tab === 'categories' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" variant={showCatForm ? 'outline' : 'primary'} onClick={() => setShowCatForm((v) => !v)}>
              {showCatForm ? <><X className="size-4" /> Cancel</> : <><Plus className="size-4" /> Add Category</>}
            </Button>
          </div>

          {showCatForm && (
            <form onSubmit={handleCreateCategory} className="grid gap-4 rounded-3xl border border-ink-200 bg-white p-5 shadow-soft sm:grid-cols-4 sm:items-end sm:p-6">
              <Field label="Name" required>{(p) => <Input {...p} value={catForm.name} onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))} />}</Field>
              <Field label="Description">{(p) => <Input {...p} value={catForm.description} onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))} />}</Field>
              <Field label="Sort Order">{(p) => <Input {...p} type="number" value={catForm.sort_order} onChange={(e) => setCatForm((f) => ({ ...f, sort_order: Number(e.target.value) }))} />}</Field>
              <Button type="submit" loading={busy} className="h-11">Save Category</Button>
            </form>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => {
              const delKey = `cat-${c.id}`;
              const confirming = confirmDeleteKey === delKey;
              return (
                <div key={c.id} className="flex items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-bold">{c.name}</p>
                    <p className="truncate text-xs text-ink-500">{c.description ?? 'Active category'}</p>
                  </div>
                  {confirming ? (
                    <div className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-lg bg-ink-100 px-2.5 py-1 text-xs font-semibold">No</button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(`/categories/${c.id}`, [['manage', 'admin', 'categories']])}
                        className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Delete
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(delKey)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      aria-label="Delete category"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Coffee Beans Tab */}
      {tab === 'beans' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" variant={showBeanForm ? 'outline' : 'primary'} onClick={() => setShowBeanForm((v) => !v)}>
              {showBeanForm ? <><X className="size-4" /> Cancel</> : <><Plus className="size-4" /> Add Coffee Bean</>}
            </Button>
          </div>

          {showBeanForm && (
            <form onSubmit={handleCreateBean} className="space-y-4 rounded-3xl border border-ink-200 bg-white p-5 shadow-soft sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Bean Name" required>{(p) => <Input {...p} value={beanForm.name} onChange={(e) => setBeanForm((b) => ({ ...b, name: e.target.value }))} />}</Field>
                <Field label="Origin Country" required>{(p) => <Input {...p} value={beanForm.origin_country} onChange={(e) => setBeanForm((b) => ({ ...b, origin_country: e.target.value }))} />}</Field>
                <Field label="Region">{(p) => <Input {...p} value={beanForm.region} onChange={(e) => setBeanForm((b) => ({ ...b, region: e.target.value }))} />}</Field>
                <Field label="Stock">{(p) => <Input {...p} type="number" min={0} value={beanForm.stock_quantity} onChange={(e) => setBeanForm((b) => ({ ...b, stock_quantity: Number(e.target.value) }))} />}</Field>
              </div>
              <Field label="Tasting Notes">{(p) => <Input {...p} value={beanForm.tasting_notes} onChange={(e) => setBeanForm((b) => ({ ...b, tasting_notes: e.target.value }))} placeholder="Dark chocolate, caramel, citrus" />}</Field>
              <Button type="submit" size="sm" loading={busy}>Save Coffee Bean</Button>
            </form>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {beans.map((b) => {
              const delKey = `bean-${b.id}`;
              const confirming = confirmDeleteKey === delKey;
              return (
                <div key={b.id} className="flex items-start justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-bold">{b.name}</p>
                    <p className="truncate text-xs font-medium text-brand-green">
                      {[b.region, b.origin_country].filter(Boolean).join(', ')}
                    </p>
                    {b.tasting_notes && <p className="mt-1 line-clamp-1 text-xs text-ink-500">{b.tasting_notes}</p>}
                    <Badge tone="muted" className="mt-2 tabular-nums">Stock: {b.stock_quantity ?? 0}</Badge>
                  </div>
                  {confirming ? (
                    <div className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-lg bg-ink-100 px-2.5 py-1 text-xs font-semibold">No</button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(`/admin/coffee-beans/${b.id}`, [['manage', 'admin', 'beans']])}
                        className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Delete
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(delKey)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      aria-label="Delete bean"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Announcements Tab */}
      {tab === 'announcements' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" variant={showAnnForm ? 'outline' : 'primary'} onClick={() => setShowAnnForm((v) => !v)}>
              {showAnnForm ? <><X className="size-4" /> Cancel</> : <><Plus className="size-4" /> New Announcement</>}
            </Button>
          </div>

          {showAnnForm && (
            <form onSubmit={handleCreateAnnouncement} className="space-y-4 rounded-3xl border border-ink-200 bg-white p-5 shadow-soft sm:p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Title" required className="sm:col-span-2">{(p) => <Input {...p} value={annForm.title} onChange={(e) => setAnnForm((a) => ({ ...a, title: e.target.value }))} />}</Field>
                <Field label="Category">
                  {(p) => (
                    <Select {...p} value={annForm.category} onChange={(e) => setAnnForm((a) => ({ ...a, category: e.target.value as typeof annForm.category }))}>
                      <option value="promo">Promo</option>
                      <option value="event">Event</option>
                      <option value="news">News</option>
                      <option value="update">Update</option>
                    </Select>
                  )}
                </Field>
              </div>
              <Field label="Content" required>{(p) => <Textarea {...p} value={annForm.content} onChange={(e) => setAnnForm((a) => ({ ...a, content: e.target.value }))} className="min-h-24" />}</Field>
              <Button type="submit" size="sm" loading={busy}>Publish Announcement</Button>
            </form>
          )}

          <div className="space-y-3">
            {announcements.map((a) => {
              const delKey = `ann-${a.id}`;
              const confirming = confirmDeleteKey === delKey;
              return (
                <div key={a.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:flex-row sm:items-start sm:p-5">
                  <div className="min-w-0">
                    <Badge tone="green" className="capitalize">{a.category}</Badge>
                    <h3 className="mt-2 font-display text-lg font-bold">{a.title}</h3>
                    <p className="mt-1 text-sm text-ink-500">{a.content}</p>
                  </div>
                  {confirming ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button type="button" onClick={() => setConfirmDeleteKey(null)} className="rounded-lg bg-ink-100 px-3 py-1.5 text-xs font-semibold">Cancel</button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(`/announcements/${a.id}`, [['manage', 'admin', 'announcements']])}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(delKey)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      aria-label="Delete announcement"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
